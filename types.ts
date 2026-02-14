export enum VisualType {
  Environment = "Environment Establishing",
  Action = "Action Demonstration",
  UI = "UI/Screencast",
  Diagram = "Diagram/Infographic",
  Metaphor = "Metaphor/Conceptual",
  Evidence = "Proof/Evidence",
  Reaction = "Social/People Reaction",
  Text = "Text Overlay"
}

export enum AssetFormat {
  Image = "Image",
  Video = "Video"
}

export interface BRollItem {
  id: string; // Unique ID for keying
  beat_id: string;
  transcript_excerpt: string;
  core_point: string;
  visual_type: VisualType;
  asset_format: AssetFormat;
  prompt: string;
  reasoning: string;
  
  // App state properties
  status: 'idle' | 'generating' | 'complete' | 'error';
  imageUrl?: string; // The base64 data URI
  videoUrl?: string; // The blob URL for the generated video
  error?: string;
}

export interface ProductionPlan {
  summary: {
    tone: string;
    style: string;
  };
  items: BRollItem[];
}