import { GoogleGenAI, Type, GenerateContentResponse } from "@google/genai";
import { ProductionPlan, BRollItem, VisualType, AssetFormat } from "../types";

// System instruction for the script analyzer
const ANALYZER_SYSTEM_INSTRUCTION = `
You are a world-class YouTube Director of Photography and Producer. 
Your goal is to analyze a video transcript and create a high-retention B-roll plan.
For every section of the script, create a visual idea. 
Ensure specific, highly detailed prompts for image generation.
Categorize items as either 'Image' or 'Video'. 
For 'Video' items, the prompt should describe a single key frame that represents the motion.
`;

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Executes a function with exponential backoff for 429 (Resource Exhausted) errors.
 */
async function retryWithBackoff<T>(
  fn: () => Promise<T>, 
  retries = 5, 
  backoff = 3000 // Start with 3s wait
): Promise<T> {
  try {
    return await fn();
  } catch (error: any) {
    const isQuotaError = 
      error?.status === 429 || 
      error?.code === 429 || 
      (error?.message && (
        error.message.includes('429') || 
        error.message.includes('quota') || 
        error.message.includes('RESOURCE_EXHAUSTED')
      ));

    if (isQuotaError && retries > 0) {
      console.warn(`Quota exceeded. Retrying in ${backoff}ms... (${retries} attempts left)`);
      await delay(backoff);
      // Exponential backoff: 3s -> 6s -> 12s -> 24s -> 48s
      return retryWithBackoff(fn, retries - 1, backoff * 2);
    }
    
    throw error;
  }
}

export const analyzeScript = async (script: string, title: string, targetAudience: string): Promise<ProductionPlan> => {
  try {
    // Initialize client inside function to ensure latest API key is used
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

    const prompt = `
    Video Title: ${title}
    Target Audience: ${targetAudience}
    
    Transcript:
    ${script}
    
    Please break this down into a visual plan.
    `;

    const response = await retryWithBackoff<GenerateContentResponse>(() => ai.models.generateContent({
      model: "gemini-3-pro-preview",
      contents: prompt,
      config: {
        systemInstruction: ANALYZER_SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.OBJECT,
              properties: {
                tone: { type: Type.STRING },
                style: { type: Type.STRING },
              }
            },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  beat_id: { type: Type.STRING },
                  transcript_excerpt: { type: Type.STRING },
                  core_point: { type: Type.STRING },
                  visual_type: { type: Type.STRING, enum: Object.values(VisualType) },
                  asset_format: { type: Type.STRING, enum: Object.values(AssetFormat) },
                  prompt: { type: Type.STRING, description: "A highly detailed, photorealistic image generation prompt describing the scene, lighting, camera angle, and mood." },
                  reasoning: { type: Type.STRING }
                },
                required: ["beat_id", "transcript_excerpt", "visual_type", "asset_format", "prompt"]
              }
            }
          }
        }
      }
    }));

    let text = response.text;
    if (!text) throw new Error("No response from Gemini");

    // Clean up markdown formatting if present (e.g., ```json ... ```)
    text = text.replace(/```json\n?|```/g, '').trim();

    const data = JSON.parse(text) as ProductionPlan;
    
    // Add client-side IDs and initial status
    data.items = data.items.map((item, index) => ({
      ...item,
      id: `beat-${index}-${Date.now()}`,
      status: 'idle'
    }));

    return data;

  } catch (error) {
    console.error("Error analyzing script:", error);
    throw error;
  }
};

export const generateVisualAsset = async (item: BRollItem): Promise<string> => {
  try {
    // Initialize client inside function to ensure latest API key is used
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

    // We use gemini-3-pro-image-preview for high quality images
    const model = "gemini-3-pro-image-preview";
    
    // Enhance prompt for specific style requested by user (dark, neon, sleek) if not present
    const enhancedPrompt = `${item.prompt}. 
    Style: High quality, cinematic lighting, 4k, professional. 
    Aspect Ratio 16:9.`;

    const response = await retryWithBackoff<GenerateContentResponse>(() => ai.models.generateContent({
      model: model,
      contents: {
        parts: [{ text: enhancedPrompt }]
      },
      config: {
        imageConfig: {
            aspectRatio: "16:9",
            imageSize: "2K"
        }
      }
    }));

    // Extract image
    // Gemini returns parts. We need to find the inlineData part.
    let base64Data = "";
    
    const candidates = response.candidates;
    if (candidates && candidates.length > 0) {
        const parts = candidates[0].content.parts;
        for (const part of parts) {
            if (part.inlineData && part.inlineData.data) {
                base64Data = part.inlineData.data;
                break;
            }
        }
    }

    if (!base64Data) {
        throw new Error("No image data found in response");
    }

    return `data:image/png;base64,${base64Data}`;

  } catch (error) {
    console.error("Error generating image:", error);
    throw error;
  }
};

export const generateVideoAsset = async (item: BRollItem): Promise<string> => {
  try {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const model = 'veo-3.1-fast-generate-preview';
    
    // Initial generation request needs backoff as it's expensive
    let operation: any = await retryWithBackoff(() => ai.models.generateVideos({
      model: model,
      prompt: item.prompt,
      config: {
        numberOfVideos: 1,
        resolution: '720p',
        aspectRatio: '16:9'
      }
    }));

    // Polling
    while (!operation.done) {
      await delay(10000); // Wait 10s between checks to be gentle on rate limits
      // Status check also needs backoff
      operation = await retryWithBackoff(() => ai.operations.getVideosOperation({operation: operation}));
    }

    const videoUri = operation.response?.generatedVideos?.[0]?.video?.uri;
    if (!videoUri) throw new Error("Video generation failed");

    // Fetch the actual video blob
    const response = await fetch(`${videoUri}&key=${process.env.API_KEY}`);
    if (!response.ok) throw new Error("Failed to download video file");
    
    const blob = await response.blob();
    return URL.createObjectURL(blob); 

  } catch (error) {
    console.error("Error generating video:", error);
    throw error;
  }
};