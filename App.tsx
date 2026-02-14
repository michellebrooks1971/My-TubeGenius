import React, { useState, useEffect } from 'react';
import JSZip from 'jszip';
import { Button } from './components/Button';
import { Input, TextArea } from './components/Input';
import { StatusBadge } from './components/StatusBadge';
import { analyzeScript, generateVisualAsset, generateVideoAsset } from './services/geminiService';
import { ProductionPlan, BRollItem, VisualType, AssetFormat } from './types';

// Icons
const MagicIcon = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
  </svg>
);

const DownloadIcon = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
  </svg>
);

const BackIcon = () => (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
    </svg>
  );

const EditIcon = () => (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
    </svg>
);

const RefreshIcon = () => (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
    </svg>
);

const PlusIcon = () => (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
    </svg>
  );

const TextIcon = () => (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
);

function App() {
  const [hasApiKey, setHasApiKey] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [title, setTitle] = useState('');
  const [audience, setAudience] = useState('');
  const [script, setScript] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [plan, setPlan] = useState<ProductionPlan | null>(null);
  
  // Editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<BRollItem>>({});

  useEffect(() => {
    const checkKey = async () => {
      const aistudio = (window as any).aistudio;
      if (aistudio?.hasSelectedApiKey) {
        const hasKey = await aistudio.hasSelectedApiKey();
        setHasApiKey(hasKey);
      }
    };
    checkKey();
  }, []);

  const handleSelectKey = async () => {
    const aistudio = (window as any).aistudio;
    if (aistudio?.openSelectKey) {
      await aistudio.openSelectKey();
      setHasApiKey(true);
    } else {
      console.warn("window.aistudio not available, assuming key is set globally for dev");
      setHasApiKey(true);
    }
  };

  const handleError = (e: any, itemId?: string) => {
      console.error(e);
      if (e.message?.includes("Requested entity was not found") || e.message?.includes("403") || e.toString().includes("403")) {
          setHasApiKey(false);
          if (itemId) {
              setPlan(prev => ({
                ...prev!,
                items: prev!.items.map(i => i.id === itemId ? { ...i, status: 'idle' } : i)
              }));
          }
          handleSelectKey();
      } else if (itemId) {
          setPlan(prev => ({
            ...prev!,
            items: prev!.items.map(i => i.id === itemId ? { ...i, status: 'error', error: e.message || 'Failed' } : i)
          }));
      }
  };

  const handleAnalyze = async () => {
    if (!script.trim()) return;
    setIsAnalyzing(true);
    try {
      const result = await analyzeScript(script, title, audience);
      setPlan(result);
      setStep(2);
    } catch (e: any) {
      handleError(e);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleGenerateAsset = async (itemId: string, type: 'image' | 'video' = 'image') => {
    if (!plan) return;

    // Set Generating state
    setPlan(prev => ({
      ...prev!,
      items: prev!.items.map(i => i.id === itemId ? { ...i, status: 'generating' } : i)
    }));

    try {
      const item = plan.items.find(i => i.id === itemId);
      if (!item) return;

      if (type === 'video') {
         const videoUrl = await generateVideoAsset(item);
         setPlan(prev => ({
            ...prev!,
            items: prev!.items.map(i => i.id === itemId ? { ...i, status: 'complete', videoUrl } : i)
          }));
      } else {
         const imageUrl = await generateVisualAsset(item);
         setPlan(prev => ({
            ...prev!,
            items: prev!.items.map(i => i.id === itemId ? { ...i, status: 'complete', imageUrl } : i)
          }));
      }

    } catch (e: any) {
      handleError(e, itemId);
    }
  };

  const handleDownload = (item: BRollItem, type: 'image' | 'video') => {
    const url = type === 'image' ? item.imageUrl : item.videoUrl;
    if (!url) return;
    
    const link = document.createElement('a');
    link.href = url;
    const ext = type === 'image' ? 'png' : 'mp4';
    link.download = `TubeGenius_${item.beat_id.replace(/[^a-z0-9]/gi, '_')}_${type}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadAll = async () => {
      if (!plan) return;
      const readyItems = plan.items.filter(i => i.imageUrl || i.videoUrl);
      if (readyItems.length === 0) {
        alert("No assets generated yet. Please generate some images or videos first.");
        return;
      }

      setIsZipping(true);
      try {
        const zip = new JSZip();
        // Sanitize folder name
        const folderName = `TubeGenius_${(title || 'Assets').replace(/[^a-z0-9]/gi, '_')}`;
        const folder = zip.folder(folderName);
        
        if (!folder) throw new Error("Could not create zip folder");

        // Process items
        await Promise.all(readyItems.map(async (item) => {
            // Clean ID for filename
            const beatId = item.beat_id.replace(/[^a-z0-9]/gi, '_'); 
            
            if (item.imageUrl) {
                // item.imageUrl is "data:image/png;base64,..."
                // We split at ',' to get the data part for JSZip
                const parts = item.imageUrl.split(',');
                if (parts.length === 2) {
                    folder.file(`${beatId}_image.png`, parts[1], {base64: true});
                }
            }
            
            if (item.videoUrl) {
                try {
                    // item.videoUrl is a blob URL "blob:..."
                    const response = await fetch(item.videoUrl);
                    const blob = await response.blob();
                    folder.file(`${beatId}_video.mp4`, blob);
                } catch (err) {
                    console.error(`Failed to zip video for ${beatId}`, err);
                }
            }
        }));

        // Generate zip
        const content = await zip.generateAsync({type:"blob"});
        const url = URL.createObjectURL(content);
        
        // Trigger download
        const link = document.createElement('a');
        link.href = url;
        link.download = `${folderName}.zip`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        // Cleanup
        setTimeout(() => URL.revokeObjectURL(url), 1000);

      } catch (e) {
          console.error("Download All failed", e);
          alert("Failed to compress files. Please try downloading items individually.");
      } finally {
          setIsZipping(false);
      }
  };
  
  const handleDownloadPrompts = () => {
      if (!plan) return;
      let content = `Production Plan: ${title}\nTarget Audience: ${audience}\n\n`;
      plan.items.forEach(item => {
        content += `[${item.beat_id}] ${item.visual_type} (${item.asset_format})\n`;
        content += `Script: "${item.transcript_excerpt}"\n`;
        content += `Prompt: ${item.prompt}\n`;
        content += `----------------------------------------\n\n`;
      });
      
      const blob = new Blob([content], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_prompts.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
  };

  const handleBatchGenerate = () => {
      if (!plan) return;
      const idleItems = plan.items.filter(i => i.status === 'idle');
      idleItems.forEach(item => handleGenerateAsset(item.id, 'image')); // Batch generate primarily images for speed
  };

  const handleRetryFailed = () => {
      if (!plan) return;
      const failedItems = plan.items.filter(i => i.status === 'error');
      failedItems.forEach(item => handleGenerateAsset(item.id, 'image'));
  };

  const handleAddItem = () => {
      if (!plan) return;
      const newItem: BRollItem = {
          id: `manual-${Date.now()}`,
          beat_id: `Beat ${plan.items.length + 1}`,
          transcript_excerpt: "",
          core_point: "",
          visual_type: VisualType.Environment,
          asset_format: AssetFormat.Image,
          prompt: "Describe the image you want to generate...",
          reasoning: "Added manually",
          status: 'idle'
      };
      setPlan(prev => ({
          ...prev!,
          items: [...prev!.items, newItem]
      }));
      // Automatically enter edit mode
      handleEdit(newItem);
  };

  const handleEdit = (item: BRollItem) => {
      setEditingId(item.id);
      setEditForm({...item});
  };

  const handleSaveEdit = () => {
      if (!plan || !editingId) return;
      setPlan(prev => ({
          ...prev!,
          items: prev!.items.map(i => i.id === editingId ? { ...i, ...editForm } : i)
      }));
      setEditingId(null);
      setEditForm({});
  };

  const handleCancelEdit = () => {
      setEditingId(null);
      setEditForm({});
  };

  // --- Views ---

  const renderWelcomeStep = () => (
    <div className="max-w-2xl mx-auto space-y-8 animate-fade-in pt-12">
       <div className="text-center space-y-4 mb-12">
           <h1 className="text-5xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white via-purple-200 to-white">
           TubeGenius
           </h1>
           <p className="text-xl text-app-muted">
           Connect your Google Cloud project to access professional AI production tools.
           </p>
       </div>

       <div className="bg-app-card border border-app-cardBorder p-10 rounded-2xl shadow-2xl shadow-purple-900/20 flex flex-col items-center gap-6">
           <div className="w-20 h-20 bg-app-cardBorder rounded-full flex items-center justify-center mb-2">
               <svg className="w-10 h-10 text-app-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
               </svg>
           </div>
           
           <p className="text-center text-gray-300">
               This app requires a paid API key for high-quality 2K image generation and Veo Video generation. 
               Please select a project with billing enabled.
           </p>

           <Button onClick={handleSelectKey} className="w-full max-w-sm">
               Select API Key
           </Button>

           <a 
               href="https://ai.google.dev/gemini-api/docs/billing" 
               target="_blank" 
               rel="noopener noreferrer"
               className="text-xs text-app-primary hover:text-purple-300 underline"
           >
               Learn about Gemini API billing
           </a>
       </div>
    </div>
 );

  const renderInputStep = () => (
    <div className="max-w-4xl mx-auto space-y-8 animate-fade-in">
      <div className="text-center space-y-4 mb-12">
        <h1 className="text-5xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white via-purple-200 to-white">
          Production Wizard
        </h1>
        <p className="text-xl text-app-muted">
          Turn your transcript into a visual masterpiece with one click.
        </p>
      </div>

      <div className="bg-app-card border border-app-cardBorder p-8 rounded-2xl shadow-2xl shadow-purple-900/20 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Input 
            label="Video Title" 
            placeholder="e.g., How to Master Affiliate Marketing" 
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Input 
            label="Target Audience" 
            placeholder="e.g., Beginners, Entrepreneurs"
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
          />
        </div>
        
        <div className="h-64">
          <TextArea 
            label="Video Transcript" 
            placeholder="Paste your full script here..." 
            value={script}
            onChange={(e) => setScript(e.target.value)}
            className="h-full font-mono text-sm"
          />
        </div>

        <div className="pt-4 flex justify-end gap-4">
          {plan && (
             <Button 
                onClick={() => setStep(2)} 
                variant="secondary"
                className="w-full md:w-auto"
            >
                Return to Assets
            </Button>
          )}
          <Button 
            onClick={handleAnalyze} 
            isLoading={isAnalyzing}
            className="w-full md:w-auto"
          >
            <MagicIcon />
            {isAnalyzing ? 'Analyzing Script...' : 'Generate Visual Plan'}
          </Button>
        </div>
      </div>
    </div>
  );

  const renderDashboardStep = () => (
    <div className="max-w-7xl mx-auto animate-fade-in pb-20">
      {/* Header */}
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center mb-8 gap-6">
        <div>
          <button 
            onClick={() => setStep(1)} 
            className="text-app-muted hover:text-white flex items-center gap-2 mb-2 text-sm font-semibold uppercase tracking-wider transition-colors"
          >
            <BackIcon /> Back to Editor
          </button>
          <h2 className="text-3xl font-bold text-white">Production Plan</h2>
          <div className="flex items-center gap-4 mt-2">
            <span className="text-app-muted text-sm">{plan?.items.length} beats</span>
            <div className="bg-app-card border border-app-cardBorder px-3 py-1 rounded-lg">
                <span className="text-xs text-app-muted uppercase mr-2">Tone</span>
                <span className="text-sm font-medium text-app-secondary">{plan?.summary.tone}</span>
            </div>
            <div className="bg-app-card border border-app-cardBorder px-3 py-1 rounded-lg">
                <span className="text-xs text-app-muted uppercase mr-2">Style</span>
                <span className="text-sm font-medium text-white">{plan?.summary.style}</span>
            </div>
          </div>
        </div>

        {/* Action Bar */}
        <div className="flex flex-wrap gap-3 bg-app-card border border-app-cardBorder p-2 rounded-xl">
             <Button variant="secondary" onClick={handleBatchGenerate} title="Generate images for all items">
                <MagicIcon /> Batch Generate Images
             </Button>
             <Button variant="secondary" onClick={handleDownloadAll} isLoading={isZipping} title="Download all generated assets as ZIP">
                <DownloadIcon /> {isZipping ? 'Zipping...' : 'Download All'}
             </Button>
             <Button variant="secondary" onClick={handleDownloadPrompts} title="Download prompts text file">
                <TextIcon /> Download Prompts
             </Button>
             <Button variant="secondary" onClick={handleRetryFailed} title="Retry failed items">
                <RefreshIcon /> Retry Failed
             </Button>
             <Button variant="primary" onClick={handleAddItem}>
                <PlusIcon /> Add Beat
             </Button>
        </div>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {plan?.items.map((item) => (
          <div 
            key={item.id} 
            className={`bg-app-card border ${editingId === item.id ? 'border-app-primary' : 'border-app-cardBorder'} rounded-2xl overflow-hidden hover:border-purple-500/30 transition-all shadow-lg flex flex-col`}
          >
            {/* Edit Mode */}
            {editingId === item.id ? (
                <div className="p-6 space-y-4">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-bold text-white">Edit Beat</h3>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                        <div className="flex flex-col gap-2">
                            <label className="text-xs font-semibold text-app-muted uppercase">Format</label>
                            <select 
                                className="bg-app-bg border border-app-cardBorder rounded-lg p-3 text-white focus:border-app-primary outline-none"
                                value={editForm.asset_format}
                                onChange={(e) => setEditForm({...editForm, asset_format: e.target.value as AssetFormat})}
                            >
                                <option value={AssetFormat.Image}>Image</option>
                                <option value={AssetFormat.Video}>Video</option>
                            </select>
                        </div>
                         <div className="flex flex-col gap-2">
                            <label className="text-xs font-semibold text-app-muted uppercase">Type</label>
                             <select 
                                className="bg-app-bg border border-app-cardBorder rounded-lg p-3 text-white focus:border-app-primary outline-none"
                                value={editForm.visual_type}
                                onChange={(e) => setEditForm({...editForm, visual_type: e.target.value as VisualType})}
                            >
                                {Object.values(VisualType).map(t => <option key={t} value={t}>{t}</option>)}
                            </select>
                        </div>
                    </div>

                     <div className="flex flex-col gap-2">
                        <label className="text-xs font-semibold text-app-muted uppercase">Script Excerpt</label>
                        <textarea 
                            className="bg-app-bg border border-app-cardBorder rounded-lg p-3 text-white focus:border-app-primary outline-none resize-none h-20"
                            value={editForm.transcript_excerpt}
                            onChange={(e) => setEditForm({...editForm, transcript_excerpt: e.target.value})}
                        />
                    </div>
                    
                     <div className="flex flex-col gap-2">
                        <label className="text-xs font-semibold text-app-muted uppercase">Visual Prompt</label>
                        <textarea 
                            className="bg-app-bg border border-app-cardBorder rounded-lg p-3 text-white focus:border-app-primary outline-none resize-none h-32"
                            value={editForm.prompt}
                            onChange={(e) => setEditForm({...editForm, prompt: e.target.value})}
                        />
                    </div>

                    <div className="flex justify-end gap-3 pt-4">
                        <Button variant="outline" onClick={handleCancelEdit}>Cancel</Button>
                        <Button variant="primary" onClick={handleSaveEdit}>Save Changes</Button>
                    </div>
                </div>
            ) : (
                <>
                {/* Visual Preview Area */}
                <div className="aspect-video w-full bg-[#0a0814] relative group">
                {/* Display Image if available */}
                {item.imageUrl && (
                     <img 
                     src={item.imageUrl} 
                     alt={item.visual_type} 
                     className="w-full h-full object-cover"
                     />
                )}
                {/* Display Video if available (overrides image if present and prioritized, but for now we might show image as poster) */}
                {item.videoUrl && !item.imageUrl && (
                    <video 
                        src={item.videoUrl} 
                        className="w-full h-full object-cover"
                        controls
                    />
                )}

                {/* Loading/Empty State */}
                {(!item.imageUrl && !item.videoUrl) && (
                    <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center border-b border-app-cardBorder">
                    {item.status === 'generating' ? (
                        <div className="flex flex-col items-center">
                            <div className="w-12 h-12 border-4 border-app-primary border-t-transparent rounded-full animate-spin mb-4"></div>
                            <p className="text-app-primary animate-pulse">Creating Asset...</p>
                        </div>
                    ) : (
                        <>
                            <div className="text-6xl mb-4 opacity-20">
                                {item.asset_format === 'Video' ? '🎥' : '🖼️'}
                            </div>
                            <p className="text-app-muted mb-6 max-w-xs mx-auto text-sm">
                                {item.reasoning}
                            </p>
                            {item.status === 'error' && (
                                <p className="text-red-400 text-sm mb-2 font-bold">{item.error || 'Generation failed'}</p>
                            )}
                            <div className="flex flex-col gap-2">
                                <Button onClick={() => handleGenerateAsset(item.id, 'image')}>
                                    Generate Image
                                </Button>
                                {item.asset_format === 'Video' && (
                                    <Button variant="outline" onClick={() => handleGenerateAsset(item.id, 'video')}>
                                        Generate Video
                                    </Button>
                                )}
                            </div>
                        </>
                    )}
                    </div>
                )}
                
                {/* Overlay for Downloads (Only appears if assets exist) */}
                {(item.imageUrl || item.videoUrl) && (
                    <div className="absolute inset-0 bg-black/80 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-3">
                        {item.imageUrl && (
                            <Button onClick={() => handleDownload(item, 'image')} variant="primary" className="w-48">
                                <DownloadIcon /> Download PNG
                            </Button>
                        )}
                         {item.videoUrl && (
                            <Button onClick={() => handleDownload(item, 'video')} variant="primary" className="w-48">
                                <DownloadIcon /> Download MP4
                            </Button>
                        )}
                        <div className="flex gap-2 mt-2">
                            <Button onClick={() => handleGenerateAsset(item.id, 'image')} variant="secondary" className="text-xs px-3 py-2">
                                <RefreshIcon /> Redo Image
                            </Button>
                             {item.asset_format === 'Video' && (
                                <Button onClick={() => handleGenerateAsset(item.id, 'video')} variant="secondary" className="text-xs px-3 py-2">
                                     <RefreshIcon /> Redo Video
                                </Button>
                             )}
                        </div>
                    </div>
                )}
                
                {/* Badges */}
                <div className="absolute top-4 left-4 flex flex-col gap-2">
                     <StatusBadge status={item.status} type={item.asset_format === 'Video' ? 'Video' : 'Image'} />
                     {item.videoUrl && <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-900/80 text-purple-200 border border-purple-700">MP4 Ready</span>}
                </div>
                </div>

                {/* Text Content */}
                <div className="p-6 flex-1 flex flex-col relative">
                <button 
                    onClick={() => handleEdit(item)}
                    className="absolute top-4 right-4 text-app-muted hover:text-white p-2 hover:bg-white/5 rounded-lg transition-colors"
                >
                    <EditIcon />
                </button>

                <div className="flex justify-between items-start mb-4 pr-10">
                    <div>
                        <h3 className="text-lg font-bold text-white mb-1">{item.visual_type}</h3>
                        <p className="text-xs text-app-secondary uppercase font-bold tracking-wider">{item.beat_id}</p>
                    </div>
                </div>
                
                <div className="space-y-4 flex-1">
                    <div>
                        <label className="text-xs font-semibold text-app-muted uppercase">Script Reference</label>
                        <p className="text-gray-300 italic text-sm border-l-2 border-app-cardBorder pl-3 mt-1 line-clamp-3 hover:line-clamp-none transition-all">
                            "{item.transcript_excerpt}"
                        </p>
                    </div>
                    
                    <div>
                        <label className="text-xs font-semibold text-app-muted uppercase">AI Prompt</label>
                        <div className="bg-[#0f0b1e] p-3 rounded-lg mt-1 border border-app-cardBorder/50">
                            <p className="text-xs text-gray-400 font-mono leading-relaxed line-clamp-4 hover:line-clamp-none transition-all">
                                {item.prompt}
                            </p>
                        </div>
                    </div>
                </div>
                </div>
                </>
            )}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#050505] text-white font-sans selection:bg-purple-500/30">
        {/* Navbar */}
        <nav className="border-b border-white/5 bg-[#050505]/50 backdrop-blur-xl sticky top-0 z-50">
            <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-purple-600 to-pink-600 flex items-center justify-center shadow-lg shadow-purple-900/20">
                        <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                        </svg>
                    </div>
                    <span className="font-bold text-lg tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-400">
                        TubeGenius
                    </span>
                </div>

                {hasApiKey && (
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-green-500/10 border border-green-500/20">
                            <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></div>
                            <span className="text-xs font-medium text-green-400">API Connected</span>
                        </div>
                    </div>
                )}
            </div>
        </nav>

        {/* Main Content */}
        <main className="p-6">
            {!hasApiKey ? (
                renderWelcomeStep()
            ) : (
                <>
                    {step === 1 && renderInputStep()}
                    {step === 2 && renderDashboardStep()}
                </>
            )}
        </main>
    </div>
  );
}

export default App;