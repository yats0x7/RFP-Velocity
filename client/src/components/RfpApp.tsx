'use client';

import { useState, useRef } from 'react';
import { cn } from '@/lib/utils';
import { Upload, FileText, CheckCircle2, Sliders, Download, Play, RefreshCw, AlertCircle } from 'lucide-react';

// ================= TYPES =================
interface LineItem {
    id?: string;
    description: string;
    quantity?: number;
    unit?: string;
    matchedSku?: {
        skuCode: string;
        baseCost: number;
        name: string;
    } | null;
    matchConfidence?: number;
}

interface RfpData {
    id: string;
    buyerName?: string;
    deadline?: string;
    summary?: string;
    lineItems: LineItem[];
}

export default function RfpApp() {
    // ================= STATE =================
    const [activeStep, setActiveStep] = useState<number>(1);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [statusMsg, setStatusMsg] = useState<string | null>(null);

    // Data State
    const [rfpData, setRfpData] = useState<RfpData | null>(null);
    const [rfpText, setRfpText] = useState<string>('');
    const [margin, setMargin] = useState<number>(20);
    const [proposalHtml, setProposalHtml] = useState<string | null>(null);

    // Refs
    const fileInputRef = useRef<HTMLInputElement>(null);

    // ================= ACTIONS =================

    // STEP 1: Upload Catalog
    const handleUploadCatalog = async () => {
        const file = fileInputRef.current?.files?.[0];
        if (!file) {
            setError('Please select a CSV file first.');
            return;
        }

        setIsLoading(true);
        setError(null);
        setStatusMsg(null);

        const formData = new FormData();
        formData.append('file', file);

        try {
            const res = await fetch('/api/skus/upload-csv', {
                method: 'POST',
                body: formData,
            });
            const text = await res.text();
            let data;
            try {
                data = JSON.parse(text);
            } catch (err) {
                console.error('Failed to parse response:', text);
                throw new Error('Server returned invalid JSON. See console.');
            }

            if (!res.ok) throw new Error(data.error || 'Upload failed');

            setStatusMsg(`Successfully loaded ${data.count} SKUs`);
            // Optional: Auto-advance or let user feel good about it
        } catch (err: any) {
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    };

    // STEP 2: Analyze Text
    const handleAnalyze = async () => {
        if (!rfpText.trim()) {
            setError('Please enter RFP text.');
            return;
        }

        setIsLoading(true);
        setError(null);

        try {
            const res = await fetch('/api/rfp/analyze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ rfpText }),
            });
            const text = await res.text();
            let data;
            try {
                data = JSON.parse(text);
            } catch (err) {
                console.error('Failed to parse response:', text);
                throw new Error('Server returned invalid JSON. See console.');
            }

            if (!res.ok) throw new Error(data.error || 'Analysis failed');

            setRfpData(data);
            setActiveStep(3); // Advance to matching
        } catch (err: any) {
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    };

    // STEP 3: Run Match
    const handleMatch = async () => {
        if (!rfpData?.id) return;

        setIsLoading(true);
        setError(null);

        try {
            const res = await fetch(`/api/rfp/${rfpData.id}/match`, {
                method: 'POST',
            });
            const text = await res.text();
            let data;
            try {
                data = JSON.parse(text);
            } catch (err) {
                console.error('Failed to parse response:', text);
                throw new Error('Server returned invalid JSON. See console.');
            }

            if (!res.ok) throw new Error(data.error || 'Matching failed');

            setRfpData(prev => prev ? ({ ...prev, lineItems: data.lineItems }) : null);
            setActiveStep(4); // Advance to generation
        } catch (err: any) {
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    };

    // STEP 4: Generate Proposal
    const handleGenerate = async () => {
        if (!rfpData?.id) return;

        setIsLoading(true);
        setError(null);

        try {
            const res = await fetch(`/api/rfp/${rfpData.id}/generate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ marginPercent: margin }),
            });
            const text = await res.text();
            let data;
            try {
                data = JSON.parse(text);
            } catch (err) {
                console.error('Failed to parse response:', text);
                throw new Error('Server returned invalid JSON. See console.');
            }

            if (!res.ok) throw new Error(data.error || 'Generation failed');

            setProposalHtml(data.html);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    };

    // Downloads
    const handleDownload = (type: 'html' | 'pdf' | 'docx') => {
        if (!rfpData?.id) return;

        if (type === 'html' && proposalHtml) {
            const fullHtml = `
      <!DOCTYPE html>
      <html>
      <head>
          <title>Proposal</title>
          <style>
              body { font-family: sans-serif; max-width: 800px; margin: 2rem auto; line-height: 1.6; }
              table { width: 100%; border-collapse: collapse; margin: 1rem 0; }
              th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
              th { background-color: #f4f4f4; }
          </style>
      </head>
      <body>
          ${proposalHtml}
      </body>
      </html>`;
            const blob = new Blob([fullHtml], { type: 'text/html' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `proposal-${rfpData.id}.html`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            return;
        }

        // For backend downloads
        const endpoint = type === 'pdf' ? 'download/pdf' : 'download/docx';

        // Trigger backend download
        // Using simple window.open or fetch+blob for better auth/error handling
        // We'll use the fetch approach to keep it clean

        setIsLoading(true);
        fetch(`/api/rfp/${rfpData.id}/${endpoint}`, { method: 'POST' })
            .then(res => {
                if (!res.ok) throw new Error('Download failed');
                return res.blob();
            })
            .then(blob => {
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `proposal-${rfpData.id}.${type}`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
            })
            .catch(err => setError(err.message))
            .finally(() => setIsLoading(false));
    };


    // ================= RENDER =================
    return (
        <div className="relative z-10 container mx-auto px-4 py-8 h-screen overflow-y-auto scrollbar-thin scrollbar-thumb-white/20 hover:scrollbar-thumb-white/40">

            {/* Header */}
            <header className="mb-12 text-center">
                <h1 className="text-5xl md:text-6xl font-extrabold tracking-tight bg-gradient-to-r from-white to-indigo-200 bg-clip-text text-transparent mb-3 drop-shadow-xl">
                    RFP Velocity
                </h1>
                <p className="text-xl text-white/80 font-light tracking-wide">
                    Proposal Generation Tool
                </p>
            </header>

            {/* Main Content Area */}
            <main className="max-w-4xl mx-auto space-y-8 pb-20">

                {/* --- Global Error/Status --- */}
                {error && (
                    <div className="bg-red-500/20 backdrop-blur-md border border-red-500/50 text-white p-4 rounded-xl flex items-center gap-3">
                        <AlertCircle className="w-5 h-5 text-red-300" />
                        <span>{error}</span>
                    </div>
                )}

                {/* --- STEP 1: Catalog --- */}
                <section className={cn(
                    "bg-white/10 backdrop-blur-xl border border-white/20 rounded-2xl p-8 shadow-2xl transition-all duration-300",
                    "hover:bg-white/15 hover:translate-y-[-4px]",
                    activeStep === 1 ? "opacity-100" : "opacity-80"
                )}>
                    <div className="flex justify-between items-center mb-6 pb-4 border-b border-white/10">
                        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                            <Upload className="w-6 h-6 text-indigo-300" />
                            Catalog Data
                        </h2>
                        <span className="bg-white/20 text-white px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider">Step 1</span>
                    </div>

                    <div className="space-y-4">
                        <div>
                            <label className="block text-xs font-bold text-white/60 uppercase tracking-widest mb-2">SKU Catalog (CSV)</label>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".csv"
                                className="w-full text-sm text-slate-300
                  file:mr-4 file:py-2 file:px-4
                  file:rounded-full file:border-0
                  file:text-sm file:font-semibold
                  file:bg-indigo-500 file:text-white
                  hover:file:bg-indigo-600
                  cursor-pointer bg-black/20 rounded-xl p-2 border border-white/10"
                            />
                            {statusMsg && <p className="mt-2 text-emerald-400 text-sm font-medium flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> {statusMsg}</p>}
                        </div>

                        <div className="flex justify-end">
                            <button
                                onClick={handleUploadCatalog}
                                disabled={isLoading}
                                className="bg-white/10 hover:bg-white/20 text-white border border-white/20 px-6 py-3 rounded-xl font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {isLoading ? 'Uploading...' : 'Upload Catalog'}
                            </button>
                        </div>
                    </div>
                </section>

                {/* --- STEP 2: Analysis --- */}
                <section className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-2xl p-8 shadow-2xl transition-all duration-300 hover:bg-white/15 hover:translate-y-[-4px]">
                    <div className="flex justify-between items-center mb-6 pb-4 border-b border-white/10">
                        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                            <FileText className="w-6 h-6 text-indigo-300" />
                            RFP Analysis
                        </h2>
                        <span className="bg-white/20 text-white px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider">Step 2</span>
                    </div>

                    <div className="space-y-6">
                        <div>
                            <label className="block text-xs font-bold text-white/60 uppercase tracking-widest mb-2">RFP Raw Text</label>
                            <textarea
                                value={rfpText}
                                onChange={(e) => setRfpText(e.target.value)}
                                placeholder="Paste the full text of the RFP here..."
                                className="w-full h-48 bg-black/20 border border-white/10 rounded-xl p-4 text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all font-mono text-sm resize-y"
                            />
                        </div>

                        <div className="flex justify-end">
                            <button
                                onClick={handleAnalyze}
                                disabled={isLoading}
                                className="bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white px-6 py-3 rounded-xl font-semibold shadow-lg shadow-indigo-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                            >
                                {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                                Analyze Text
                            </button>
                        </div>

                        {/* Analysis Result */}
                        {rfpData && (
                            <div className="mt-8 pt-8 border-t border-white/10 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                <h3 className="text-xs font-bold text-white/50 uppercase tracking-widest mb-4">Key Details</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="bg-black/20 p-4 rounded-xl border border-white/5">
                                        <label className="block text-xs text-white/50 uppercase tracking-wider mb-1">Buyer Name</label>
                                        <div className="text-lg font-medium text-white">{rfpData.buyerName || 'N/A'}</div>
                                    </div>
                                    <div className="bg-black/20 p-4 rounded-xl border border-white/5">
                                        <label className="block text-xs text-white/50 uppercase tracking-wider mb-1">Deadline</label>
                                        <div className="text-lg font-medium text-white">{rfpData.deadline || 'N/A'}</div>
                                    </div>
                                    <div className="bg-black/20 p-4 rounded-xl border border-white/5 md:col-span-2">
                                        <label className="block text-xs text-white/50 uppercase tracking-wider mb-1">Executive Summary</label>
                                        <div className="text-base text-white/80 leading-relaxed">{rfpData.summary || 'N/A'}</div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </section>

                {/* --- STEP 3: Matching --- */}
                {rfpData && (
                    <section id="section-matching" className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-2xl p-8 shadow-2xl transition-all duration-300 hover:bg-white/15 hover:translate-y-[-4px] animate-in fade-in slide-in-from-bottom-8">
                        <div className="flex justify-between items-center mb-6 pb-4 border-b border-white/10">
                            <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                                <Sliders className="w-6 h-6 text-indigo-300" />
                                Line Item Matching
                            </h2>
                            <span className="bg-white/20 text-white px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider">Step 3</span>
                        </div>

                        <p className="text-white/60 mb-6 text-sm">Review extracted items and matched SKUs.</p>

                        <div className="bg-black/20 rounded-xl border border-white/10 overflow-hidden mb-6">
                            <div className="grid grid-cols-12 gap-4 p-4 bg-white/5 border-b border-white/10 text-xs font-bold text-white/50 uppercase tracking-wider">
                                <div className="col-span-5">Description</div>
                                <div className="col-span-2 text-center">Qty</div>
                                <div className="col-span-2 text-center">Unit</div>
                                <div className="col-span-3">Matched SKU</div>
                            </div>
                            <div className="divide-y divide-white/10 max-h-[400px] overflow-y-auto">
                                {rfpData.lineItems.map((item, idx) => (
                                    <div key={idx} className="grid grid-cols-12 gap-4 p-4 text-sm items-center hover:bg-white/5 transition-colors">
                                        <div className="col-span-5 text-white">{item.description}</div>
                                        <div className="col-span-2 text-center text-white/60">{item.quantity || '-'}</div>
                                        <div className="col-span-2 text-center text-white/60">{item.unit || '-'}</div>
                                        <div className="col-span-3">
                                            {item.matchedSku ? (
                                                <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3">
                                                    <div className="text-emerald-400 font-bold text-xs mb-1">{item.matchedSku.skuCode}</div>
                                                    <div className="flex items-center gap-2 text-[10px] text-white/70">
                                                        <span className="bg-black/20 px-1.5 py-0.5 rounded">${item.matchedSku.baseCost}</span>
                                                        <span>{item.matchConfidence}% Match</span>
                                                    </div>
                                                </div>
                                            ) : (
                                                <span className="text-white/30 italic text-xs">Pending match...</span>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="flex justify-end">
                            <button
                                onClick={handleMatch}
                                disabled={isLoading}
                                className="bg-white/10 hover:bg-white/20 text-white border border-white/20 px-6 py-3 rounded-xl font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                            >
                                <Play className="w-4 h-4 fill-white" />
                                Run AI Matching
                            </button>
                        </div>
                    </section>
                )}

                {/* --- STEP 4: Generation --- */}
                {rfpData && activeStep >= 4 && (
                    <section id="section-generate" className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-2xl p-8 shadow-2xl transition-all duration-300 hover:bg-white/15 hover:translate-y-[-4px] animate-in fade-in slide-in-from-bottom-8">
                        <div className="flex justify-between items-center mb-6 pb-4 border-b border-white/10">
                            <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                                <CheckCircle2 className="w-6 h-6 text-indigo-300" />
                                Proposal Generation
                            </h2>
                            <span className="bg-white/20 text-white px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider">Step 4</span>
                        </div>

                        <div className="flex items-center gap-4 mb-6 bg-black/20 p-4 rounded-xl border border-white/10 w-fit">
                            <label className="text-sm font-bold text-white uppercase tracking-wider">Target Margin %:</label>
                            <input
                                type="number"
                                value={margin}
                                onChange={(e) => setMargin(parseFloat(e.target.value))}
                                className="w-20 bg-transparent border-b border-white/30 text-white text-center font-mono focus:outline-none focus:border-indigo-400"
                            />
                        </div>

                        <button
                            onClick={handleGenerate}
                            disabled={isLoading}
                            className="w-full bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white px-6 py-4 rounded-xl font-bold uppercase tracking-widest shadow-lg shadow-emerald-500/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed mb-8"
                        >
                            Generate Proposal
                        </button>

                        {proposalHtml && (
                            <div className="animate-in fade-in zoom-in-95 duration-500">
                                <label className="block text-xs font-bold text-white/60 uppercase tracking-widest mb-2">Proposal Preview</label>
                                <div className="bg-white text-black p-8 rounded-lg shadow-2xl max-h-[600px] overflow-y-auto font-serif mb-6">
                                    <div dangerouslySetInnerHTML={{ __html: proposalHtml }} />
                                </div>

                                <div className="flex flex-wrap gap-4 justify-end">
                                    <button onClick={() => handleDownload('html')} className="bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2.5 rounded-lg font-medium shadow-lg transition-all flex items-center gap-2">
                                        <Download className="w-4 h-4" /> HTML
                                    </button>
                                    <button onClick={() => handleDownload('pdf')} className="bg-rose-600 hover:bg-rose-500 text-white px-5 py-2.5 rounded-lg font-medium shadow-lg transition-all flex items-center gap-2">
                                        <Download className="w-4 h-4" /> PDF
                                    </button>
                                    <button onClick={() => handleDownload('docx')} className="bg-blue-600 hover:bg-blue-500 text-white px-5 py-2.5 rounded-lg font-medium shadow-lg transition-all flex items-center gap-2">
                                        <Download className="w-4 h-4" /> DOCX
                                    </button>
                                </div>
                            </div>
                        )}
                    </section>
                )}

            </main>
        </div>
    );
}
