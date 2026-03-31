import React, { useState, useEffect, useRef } from 'react';
import { 
  Upload, AlertTriangle, Mail, Loader2, MapPin, CheckCircle2, 
  XCircle, FileText, Activity, Shield, BarChart3, Clock,
  ChevronRight, Info, Eye, Wallet, Gift, Coins, ArrowUpRight,
  Trophy, Sparkles, Zap, Target, Navigation, Bell, User, Settings,
  Flame
} from 'lucide-react';
import { 
  APIProvider, 
  Map, 
  AdvancedMarker, 
  InfoWindow, 
  useMap,
  Pin
} from '@vis.gl/react-google-maps';
import { GoogleGenAI, Type } from "@google/genai";
import { motion, AnimatePresence } from "motion/react";

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
const GOOGLE_MAPS_MAP_ID = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID';

interface RoadReport {
  hazard: "Pothole" | "Broken Streetlight" | "Unreadable Sign" | "None";
  severity: number;
  coordinates: {
    lat: number;
    lng: number;
  };
  summary: string;
  timestamp?: string;
  formalReport: string;
  rewardCoins?: number;
  id: string;
  status: "Reported" | "In Progress" | "Resolved";
  authorityAction?: string;
  videoTimestamp?: string;
}

export default function App() {
  const [report, setReport] = useState<RoadReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mediaPreview, setMediaPreview] = useState<{ url: string; type: 'image' | 'video' } | null>(null);
  const [allReports, setAllReports] = useState<RoadReport[]>([
    {
      id: 'mock-1',
      hazard: 'Pothole',
      severity: 8,
      coordinates: { lat: 10.8505, lng: 76.2711 },
      summary: 'Large pothole on NH-66 near the junction.',
      formalReport: 'Formal PWD report for NH-66 pothole.',
      status: 'Resolved',
      authorityAction: 'Pothole filled and road resurfaced by PWD on March 28.',
      timestamp: '2026-03-28T10:00:00Z'
    },
    {
      id: 'mock-2',
      hazard: 'Broken Streetlight',
      severity: 6,
      coordinates: { lat: 10.8605, lng: 76.2811 },
      summary: 'Streetlight out for 3 consecutive poles.',
      formalReport: 'Formal report for streetlight failure.',
      status: 'In Progress',
      authorityAction: 'Maintenance crew dispatched. Parts ordered.',
      timestamp: '2026-03-30T18:30:00Z'
    }
  ]);
  const [activeTab, setActiveTab] = useState<'home' | 'map' | 'alerts' | 'impact'>('home');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setError(null);
    setReport(null);

    const isVideo = file.type.startsWith('video/');
    const mediaUrl = URL.createObjectURL(file);
    setMediaPreview({ url: mediaUrl, type: isVideo ? 'video' : 'image' });

    try {
      const base64Data = await fileToBase64(file);
      const aiResponse = await analyzeMedia(base64Data, file.type, isVideo);
      
      if (aiResponse) {
        aiResponse.id = Math.random().toString(36).substr(2, 9);
        aiResponse.status = "Reported";
        if (aiResponse.coordinates.lat === 0 || aiResponse.coordinates.lng === 0) {
          aiResponse.coordinates = {
            lat: 10.8505 + (Math.random() - 0.5) * 0.1,
            lng: 76.2711 + (Math.random() - 0.5) * 0.1
          };
        }
        setReport(aiResponse);
        setAllReports(prev => [aiResponse, ...prev]);
      }
    } catch (err) {
      setError("AI Analysis failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve((reader.result as string).split(',')[1]);
      reader.onerror = (error) => reject(error);
    });
  };

  const analyzeMedia = async (base64Data: string, mimeType: string, isVideo: boolean): Promise<RoadReport | null> => {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
    const model = "gemini-3-flash-preview";
    const prompt = isVideo 
      ? `Analyze this video carefully for road safety hazards. Look for:
         1. Potholes (cracks or holes in the road surface)
         2. Broken or unlit streetlights (especially if it's dark)
         3. Unreadable or damaged road signs.
         
         Identify the most critical hazard found. Return JSON with:
         - hazard: "Pothole", "Broken Streetlight", "Unreadable Sign", or "None"
         - severity: 1-10 (10 being most dangerous)
         - coordinates: { lat, lng } (Use Google Maps grounding to find the exact location)
         - summary: A brief description of what was found and at what timestamp (e.g., "0:12").
         - formalReport: A professional report for municipal authorities from the GrandTheft Road Safety Network. Emphasize that this report is critical for saving lives.
         - videoTimestamp: The time in the video where the hazard is most visible (e.g., "0:12").`
      : `Analyze this image for road safety hazards. Identify:
         1. Potholes
         2. Broken or unlit streetlights
         3. Unreadable or damaged road signs.
         
         Return JSON with hazard, severity (1-10), coordinates (lat/lng), summary, and formalReport. Use Google Maps grounding to find the exact location if visible.`;

    const response = await ai.models.generateContent({
      model: model,
      contents: [{ parts: [{ text: prompt }, { inlineData: { data: base64Data, mimeType } }] }],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            hazard: { type: Type.STRING, enum: ["Pothole", "Broken Streetlight", "Unreadable Sign", "None"] },
            severity: { type: Type.NUMBER },
            coordinates: { type: Type.OBJECT, properties: { lat: { type: Type.NUMBER }, lng: { type: Type.NUMBER } }, required: ["lat", "lng"] },
            summary: { type: Type.STRING },
            formalReport: { type: Type.STRING },
            videoTimestamp: { type: Type.STRING }
          },
          required: ["hazard", "severity", "coordinates", "summary", "formalReport"]
        },
        tools: [{ googleMaps: {} }]
      }
    });
    return response.text ? JSON.parse(response.text) : null;
  };

  return (
    <div className="min-h-screen bg-charcoal text-white font-sans selection:bg-electric-blue selection:text-white relative overflow-hidden">
      {/* Minimalist Navbar */}
      <nav className="fixed top-0 left-0 right-0 h-16 md:h-20 px-4 md:px-12 flex items-center justify-between bg-charcoal/80 backdrop-blur-xl border-b border-white/5 z-50">
        <div className="flex items-center gap-2 group cursor-pointer">
          <div className="w-8 h-8 md:w-10 md:h-10 bg-electric-blue rounded-lg md:rounded-xl flex items-center justify-center neon-glow-blue transition-transform group-hover:scale-110">
            <Shield className="text-white" size={18} />
          </div>
          <span className="text-lg md:text-xl font-black tracking-tighter uppercase">Grand<span className="text-electric-blue">Theft</span></span>
        </div>

        {/* Desktop Nav */}
        <div className="hidden md:flex items-center gap-8">
          {['Home', 'Map', 'Alerts', 'Impact'].map((tab) => (
            <button 
              key={tab}
              onClick={() => setActiveTab(tab.toLowerCase() as any)}
              className={`text-sm font-black uppercase tracking-widest transition-all hover:text-electric-blue relative group ${activeTab === tab.toLowerCase() ? 'text-electric-blue' : 'text-zinc-500'}`}
            >
              {tab}
              <span className={`absolute -bottom-2 left-0 w-0 h-0.5 bg-electric-blue transition-all group-hover:w-full ${activeTab === tab.toLowerCase() ? 'w-full' : ''}`}></span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4">
          <button className="hidden sm:block px-4 md:px-6 py-2 bg-white/5 border border-white/10 rounded-full text-[10px] md:text-xs font-black uppercase tracking-widest hover:bg-white/10 transition-all hover:neon-glow-blue">
            Connect Node
          </button>
          
          {/* Mobile Menu Button */}
          <button 
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="md:hidden w-10 h-10 flex items-center justify-center bg-white/5 rounded-lg border border-white/10"
          >
            {isMobileMenuOpen ? <XCircle size={20} /> : <Settings size={20} />}
          </button>
        </div>
      </nav>

      {/* Mobile Menu Overlay */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed inset-0 pt-20 px-6 bg-charcoal/95 backdrop-blur-2xl z-40 md:hidden"
          >
            <div className="flex flex-col gap-6">
              {['Home', 'Map', 'Alerts', 'Impact'].map((tab) => (
                <button 
                  key={tab}
                  onClick={() => {
                    setActiveTab(tab.toLowerCase() as any);
                    setIsMobileMenuOpen(false);
                  }}
                  className={`text-2xl font-black uppercase italic tracking-tighter text-left ${activeTab === tab.toLowerCase() ? 'text-electric-blue' : 'text-zinc-500'}`}
                >
                  {tab}
                </button>
              ))}
              <div className="h-px bg-white/10 my-4" />
              <button className="w-full py-4 bg-electric-blue rounded-2xl font-black uppercase italic tracking-widest neon-glow-blue">
                Connect Node
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="pt-16 md:pt-20">
        {activeTab === 'home' && (
          <div className="min-h-[calc(100vh-80px)] flex flex-col items-center justify-center p-6 md:p-12 relative overflow-hidden">
            {/* Professional 3D Background Elements */}
            <div className="absolute top-0 left-0 w-full h-full pointer-events-none overflow-hidden">
              <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-electric-blue/10 rounded-full blur-[120px]" />
              <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-safety-yellow/5 rounded-full blur-[120px]" />
            </div>

            <div className="relative z-10 w-full max-w-7xl grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
              <motion.div 
                initial={{ opacity: 0, x: -50 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.8 }}
              >
                <div className="inline-block px-4 py-1 bg-electric-blue/20 border border-electric-blue/30 rounded-full text-[10px] font-black text-electric-blue uppercase tracking-[0.3em] mb-8">
                  Next-Gen Road Safety
                </div>
                <h1 className="text-4xl sm:text-6xl md:text-8xl font-black italic uppercase leading-[0.85] mb-8 tracking-tighter text-white">
                  Your Small Help <br />
                  <span className="text-electric-blue">Saves Lives.</span>
                </h1>
                <p className="text-zinc-400 text-base md:text-xl mb-12 leading-relaxed max-w-xl font-medium">
                  Every pothole reported, every broken light flagged, is a potential accident prevented. 
                  Join the GrandTheft network and help us build a safer tomorrow through professional-grade AI monitoring.
                </p>
                
                <div className="flex flex-wrap gap-6">
                  <button 
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-primary"
                  >
                    <Upload size={20} />
                    Upload Evidence
                  </button>
                  <button 
                    onClick={() => setActiveTab('map')}
                    className="btn-secondary"
                  >
                    <Navigation size={20} />
                    Safety Map
                  </button>
                  <input type="file" ref={fileInputRef} className="hidden" onChange={handleUpload} accept="image/*,video/*" />
                </div>
              </motion.div>

              <motion.div 
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 1 }}
                className="relative"
              >
                <div className="glass-panel p-3 md:p-4 relative z-10 overflow-hidden group h-full">
                  <div className="aspect-video rounded-2xl md:rounded-[2rem] overflow-hidden relative grid grid-cols-12 grid-rows-12 gap-1 bg-[#1a1a1a]">
                    
                    {/* Main "Front Page" Clipping */}
                    <div className="col-span-8 row-span-8 bg-[#f4f1ea] p-4 md:p-6 shadow-lg relative overflow-hidden group/paper">
                      <div className="border-b-2 border-black/80 pb-2 mb-4 flex justify-between items-end">
                        <div className="font-serif font-black text-2xl md:text-4xl text-black tracking-tighter uppercase">THE KERALA CHRONICLE</div>
                        <div className="text-[8px] font-bold text-black/60 uppercase">Tuesday, March 31, 2026</div>
                      </div>
                      <div className="space-y-4">
                        <h3 className="font-serif font-black text-xl md:text-3xl text-black leading-[0.9] tracking-tight hover:text-red-700 transition-colors cursor-default">
                          HIGH COURT SLAMS PWD OVER POTHOLE DEATHS; "ROADS IN PATHETIC STATE"
                        </h3>
                        <div className="flex gap-4">
                          <div className="w-1/3">
                            <img 
                              src="https://images.unsplash.com/photo-1599422315624-4524e76a45e0?auto=format&fit=crop&q=80&w=400" 
                              className="w-full aspect-[3/4] object-cover grayscale contrast-125 border border-black/20"
                              alt="Pothole News"
                              referrerPolicy="no-referrer"
                            />
                          </div>
                          <div className="w-2/3 space-y-2">
                            <p className="font-serif text-[10px] md:text-xs text-black/80 leading-tight">
                              KOCHI: The Kerala High Court on Monday expressed strong displeasure over the recurring deaths caused by potholes on public roads. The court observed that the state of roads remains "pathetic" despite multiple warnings...
                            </p>
                            <div className="h-[1px] bg-black/10 w-full" />
                            <p className="font-serif text-[9px] md:text-[10px] font-bold text-black italic">"Citizens should not die because of administrative apathy," Justice observed.</p>
                          </div>
                        </div>
                      </div>
                      {/* Paper Texture Overlay */}
                      <div className="absolute inset-0 pointer-events-none opacity-10 bg-[url('https://www.transparenttextures.com/patterns/paper-fibers.png')]" />
                    </div>

                    {/* Side Clipping 1 */}
                    <div className="col-span-4 row-span-6 bg-[#ece9e0] p-3 shadow-md relative overflow-hidden rotate-1 group/paper">
                      <div className="border-b border-black/40 mb-2">
                        <div className="font-serif font-bold text-sm text-black uppercase tracking-widest">METRO NEWS</div>
                      </div>
                      <h4 className="font-serif font-bold text-xs md:text-sm text-black leading-tight mb-2">
                        Two-wheeler rider killed after hitting pothole in Kochi
                      </h4>
                      <img 
                        src="https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&q=80&w=400" 
                        className="w-full aspect-video object-cover grayscale contrast-110 mb-2"
                        alt="Accident News"
                        referrerPolicy="no-referrer"
                      />
                      <p className="font-serif text-[8px] md:text-[10px] text-black/70 leading-none">Police have registered a case against the contractor responsible for road maintenance.</p>
                      <div className="absolute inset-0 pointer-events-none opacity-5 bg-[url('https://www.transparenttextures.com/patterns/paper-fibers.png')]" />
                    </div>

                    {/* Bottom Clipping 1 */}
                    <div className="col-span-5 row-span-4 bg-[#f0ede4] p-3 shadow-md relative overflow-hidden -rotate-1 group/paper">
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-[8px] font-black bg-black text-white px-1">MALAPPURAM</span>
                        <span className="text-[7px] font-bold text-black/40">NH-66 UPDATE</span>
                      </div>
                      <h4 className="font-serif font-bold text-[10px] md:text-xs text-black leading-tight">
                        Rising accidents in Malappuram spark safety concerns; NHAI under fire
                      </h4>
                      <div className="absolute inset-0 pointer-events-none opacity-5 bg-[url('https://www.transparenttextures.com/patterns/paper-fibers.png')]" />
                    </div>

                    {/* Bottom Clipping 2 (Regional) */}
                    <div className="col-span-7 row-span-4 bg-[#f4f1ea] p-3 shadow-md relative overflow-hidden group/paper">
                      <div className="flex gap-3">
                        <div className="w-full">
                          <div className="font-serif font-black text-lg text-red-800 border-b border-red-800/20 mb-1">മാതൃഭൂമി</div>
                          <h4 className="font-serif font-bold text-[10px] md:text-xs text-black leading-tight">
                            റോഡിലെ കുഴികൾ: ഹൈക്കോടതി വീണ്ടും ഇടപെടുന്നു; റിപ്പോർട്ട് തേടി
                          </h4>
                          <p className="font-serif text-[8px] text-black/60 mt-1 uppercase tracking-tighter">HC seeks report on pothole-riddled roads</p>
                        </div>
                      </div>
                      <div className="absolute inset-0 pointer-events-none opacity-5 bg-[url('https://www.transparenttextures.com/patterns/paper-fibers.png')]" />
                    </div>

                    {/* Overlay Effects */}
                    <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-black/40 via-transparent to-transparent" />
                    <div className="absolute inset-0 pointer-events-none border-[1px] border-white/10" />
                  </div>
                </div>
                {/* Decorative 3D Elements */}
                <div className="absolute -top-10 -right-10 w-32 h-32 bg-electric-blue/20 rounded-full blur-3xl animate-pulse" />
                <div className="absolute -bottom-10 -left-10 w-48 h-48 bg-safety-yellow/10 rounded-full blur-3xl animate-pulse" />
              </motion.div>
            </div>

            {/* Bottom Stats Rail */}
            <div className="w-full max-w-7xl mt-12 md:mt-24 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 md:gap-8">
              {[
                { label: 'Lives Impacted', value: '12,402', icon: Activity, color: 'text-electric-blue' },
                { label: 'Hazards Neutralized', value: '8,921', icon: Shield, color: 'text-safety-yellow' },
                { label: 'Active Nodes', value: '4,105', icon: Zap, color: 'text-white' },
                { label: 'Safety Index', value: '94.2%', icon: Target, color: 'text-green-500' },
              ].map((stat, i) => (
                <div key={i} className="glass-panel p-6 md:p-8 flex items-center gap-4 md:gap-6">
                  <div className={`w-12 h-12 md:w-14 md:h-14 rounded-xl md:rounded-2xl bg-white/5 flex items-center justify-center ${stat.color}`}>
                    <stat.icon size={24} className="md:w-7 md:h-7" />
                  </div>
                  <div>
                    <div className="text-[8px] md:text-[10px] font-black text-zinc-500 uppercase tracking-widest mb-1">{stat.label}</div>
                    <div className="text-xl md:text-2xl font-black italic uppercase">{stat.value}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* AI Analysis Section (if report exists) */}
            <AnimatePresence>
              {report && (
                <motion.section 
                  initial={{ opacity: 0, y: 50 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="px-4 md:px-12 w-full max-w-6xl mt-12"
                >
                  <div className="glass-panel p-6 md:p-10 border-electric-blue/30 relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-4 md:p-8 hidden sm:block">
                      <div className="text-4xl md:text-6xl font-black text-electric-blue/10 italic uppercase">Detected</div>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:grid-cols-2 gap-12 relative z-10">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 md:gap-3 mb-6">
                          <span className="bg-electric-blue text-white px-3 md:px-4 py-1 rounded-full text-[8px] md:text-[10px] font-black uppercase tracking-widest">AI Analysis Complete</span>
                          {report.videoTimestamp && (
                            <span className="bg-safety-yellow text-black px-3 md:px-4 py-1 rounded-full text-[8px] md:text-[10px] font-black uppercase tracking-widest flex items-center gap-1">
                              <Clock size={10} /> {report.videoTimestamp}
                            </span>
                          )}
                          <span className="text-zinc-500 text-[8px] md:text-[10px] font-black uppercase tracking-widest">ID: {report.id}</span>
                        </div>
                        <h3 className="text-3xl md:text-5xl font-black italic uppercase mb-6">{report.hazard}</h3>
                        <div className="space-y-6">
                          <div className="bg-white/5 rounded-2xl p-4 md:p-6 border border-white/10">
                            <h4 className="text-[8px] md:text-[10px] font-black text-zinc-500 uppercase tracking-widest mb-3">Intelligence Summary</h4>
                            <p className="text-zinc-300 text-sm md:text-base italic leading-relaxed">"{report.summary}"</p>
                          </div>
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-6">
                            <div className="flex-1">
                              <div className="flex justify-between text-[8px] md:text-[10px] font-black uppercase mb-2">
                                <span>Severity Level</span>
                                <span className={report.severity > 7 ? 'text-red-500' : 'text-safety-yellow'}>{report.severity}/10</span>
                              </div>
                              <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden">
                                <div 
                                  className={`h-full transition-all duration-1000 ${report.severity > 7 ? 'bg-red-500' : 'bg-safety-yellow'}`}
                                  style={{ width: `${report.severity * 10}%` }}
                                ></div>
                              </div>
                            </div>
                            <button 
                              onClick={() => {
                                const subject = `GrandTheft Report: ${report.hazard}`;
                                window.location.href = `mailto:safety@grandtheft.ai?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(report.formalReport)}`;
                              }}
                              className="bg-electric-blue hover:bg-blue-600 text-white px-6 md:px-8 py-3 md:py-4 rounded-2xl font-black uppercase text-[10px] md:text-xs tracking-widest transition-all"
                            >
                              Dispatch Report
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-2xl md:rounded-3xl overflow-hidden border border-white/10 bg-black relative aspect-video group">
                        {mediaPreview && (
                          mediaPreview.type === 'image' ? (
                            <img src={mediaPreview.url} className="w-full h-full object-cover" alt="Evidence" />
                          ) : (
                            <video src={mediaPreview.url} className="w-full h-full object-cover" controls />
                          )
                        )}
                        {/* AI Monitoring Overlay on Preview */}
                        <div className="absolute inset-0 pointer-events-none p-4 md:p-6 flex flex-col justify-between z-20">
                          <div className="flex justify-between items-start">
                            <div className="text-red-600 font-black text-[7px] md:text-[8px] uppercase tracking-widest flex items-center gap-1">
                              <div className="w-1.5 h-1.5 rounded-full bg-red-600 animate-pulse" />
                              ANALYZING...
                            </div>
                            <div className="text-white/20 text-[7px] md:text-[8px] font-mono tracking-widest">SENSOR_01</div>
                          </div>
                          <div className="flex justify-between items-end">
                            <div className="text-white/20 text-[7px] md:text-[8px] font-mono tracking-widest">{new Date().toISOString().split('T')[0]}</div>
                            <div className="text-white/20 text-[7px] md:text-[8px] font-mono tracking-widest">GPS: {report.coordinates.lat.toFixed(4)}, {report.coordinates.lng.toFixed(4)}</div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>
          </div>
        )}

        {activeTab === 'map' && (
          <div className="h-[calc(100vh-80px)] relative">
            {!GOOGLE_MAPS_API_KEY ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-charcoal p-12 text-center z-50">
                <div className="glass-panel p-12 max-w-md neon-glow-blue">
                  <MapPin className="w-16 h-16 text-electric-blue mx-auto mb-6 animate-pulse" />
                  <h3 className="text-2xl font-black italic uppercase mb-4">Google Maps Required</h3>
                  <p className="text-zinc-400 text-sm mb-8 leading-relaxed">
                    To access the high-resolution AI safety map, please configure your <span className="text-electric-blue font-bold">Google Maps API Key</span> in the project settings.
                  </p>
                  <div className="bg-white/5 p-4 rounded-xl border border-white/10 text-left mb-8">
                    <p className="text-[10px] font-black text-zinc-500 uppercase tracking-widest mb-2">Required Steps:</p>
                    <ul className="text-[10px] text-zinc-400 space-y-2">
                      <li>1. Enable Maps JavaScript API</li>
                      <li>2. Enable Geocoding API</li>
                      <li>3. Add VITE_GOOGLE_MAPS_API_KEY to .env</li>
                    </ul>
                  </div>
                </div>
              </div>
            ) : (
              <APIProvider apiKey={GOOGLE_MAPS_API_KEY}>
                <Map
                  defaultCenter={{ lat: 10.8505, lng: 76.2711 }}
                  center={report ? { lat: report.coordinates.lat, lng: report.coordinates.lng } : undefined}
                  defaultZoom={12}
                  zoom={report ? 15 : undefined}
                  mapId={GOOGLE_MAPS_MAP_ID}
                  disableDefaultUI={true}
                  className="w-full h-full"
                  gestureHandling={'greedy'}
                >
                  {/* Simulated Data */}
                  {[...Array(10)].map((_, i) => (
                    <AdvancedMarker 
                      key={`sim-${i}`} 
                      position={{ 
                        lat: 10.8505 + (Math.random() - 0.5) * 0.2, 
                        lng: 76.2711 + (Math.random() - 0.5) * 0.2 
                      }}
                    >
                      <Pin background={'#0055FF'} borderColor={'#0055FF'} glyphColor={'#FFFFFF'} />
                    </AdvancedMarker>
                  ))}

                  {allReports.map((r) => (
                    <AdvancedMarker 
                      key={r.id} 
                      position={{ lat: r.coordinates.lat, lng: r.coordinates.lng }}
                    >
                      <Pin 
                        background={r.status === 'Resolved' ? '#22c55e' : r.status === 'In Progress' ? '#eab308' : '#ef4444'} 
                        borderColor={'#FFFFFF'} 
                        glyphColor={'#FFFFFF'} 
                      />
                    </AdvancedMarker>
                  ))}
                </Map>
              </APIProvider>
            )}

            {/* Map UI */}
            <div className="absolute top-4 left-4 md:top-8 md:left-8 z-[1000] space-y-4 w-[calc(100%-2rem)] md:w-auto">
              <div className="glass-panel p-4 md:p-6 md:w-64 neon-glow-blue">
                <h4 className="text-[10px] font-black text-electric-blue uppercase tracking-widest mb-4">Network Intelligence</h4>
                <div className="space-y-3">
                  <div className="flex justify-between text-xs">
                    <span className="text-zinc-400">Active Nodes</span>
                    <span className="font-black">1,240</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-zinc-400">Safety Score</span>
                    <span className="font-black text-safety-yellow">84%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'alerts' && (
          <div className="max-w-4xl mx-auto px-4 md:px-6 py-8 md:py-12 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <h2 className="text-3xl md:text-4xl font-black italic uppercase">Critical Alerts</h2>
            </div>
            <div className="space-y-4">
              {allReports.length === 0 ? (
                <div className="glass-panel p-12 text-center">
                  <Bell size={48} className="mx-auto text-zinc-700 mb-4" />
                  <p className="text-zinc-500 font-bold uppercase tracking-widest">No active alerts in your sector.</p>
                </div>
              ) : (
                allReports.map((r, i) => (
                  <div key={i} className="glass-panel p-6 flex flex-col md:flex-row gap-6 items-start justify-between group hover:border-electric-blue/30 transition-all">
                    <div className="flex items-start gap-6 flex-1">
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                        r.status === 'Resolved' ? 'bg-green-500/10 text-green-500' : 
                        r.status === 'In Progress' ? 'bg-yellow-500/10 text-yellow-500' : 
                        'bg-red-500/10 text-red-500'
                      }`}>
                        <Shield size={24} />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-1">
                          <h4 className="font-black italic uppercase text-lg">{r.hazard}</h4>
                          <span className={`text-[8px] px-2 py-0.5 rounded-full border font-black uppercase tracking-widest ${
                            r.status === 'Resolved' ? 'border-green-500 text-green-500' : 
                            r.status === 'In Progress' ? 'border-yellow-500 text-yellow-500' : 
                            'border-red-500 text-red-500'
                          }`}>
                            {r.status}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 uppercase tracking-widest mb-4">{r.summary}</p>
                        
                        {r.authorityAction && (
                          <div className="bg-electric-blue/5 border border-electric-blue/20 p-4 rounded-xl">
                            <div className="flex items-center gap-2 mb-2">
                              <CheckCircle2 size={14} className="text-electric-blue" />
                              <p className="text-[10px] font-black text-electric-blue uppercase tracking-widest">Authority Action Taken</p>
                            </div>
                            <p className="text-xs text-zinc-300 italic leading-relaxed">"{r.authorityAction}"</p>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-black uppercase mb-1 text-zinc-500">Severity</div>
                      <div className={`text-2xl font-black ${r.severity > 7 ? 'text-red-500' : 'text-safety-yellow'}`}>{r.severity}/10</div>
                      <div className="text-[8px] font-black text-zinc-600 uppercase mt-2">ID: #{r.id}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'impact' && (
          <div className="max-w-7xl mx-auto px-6 py-12 space-y-12">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <h2 className="text-3xl md:text-5xl font-black italic uppercase tracking-tighter">Community Impact</h2>
              <div className="text-left sm:text-right">
                <div className="text-[10px] font-black text-zinc-500 uppercase tracking-widest mb-1">Files Sent to PWD</div>
                <div className="text-3xl font-black text-electric-blue italic">{allReports.length}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="glass-panel p-10 text-center neon-glow-blue">
                <div className="text-6xl font-black text-electric-blue mb-2 italic">
                  {allReports.filter(r => r.hazard === 'Pothole').length}
                </div>
                <p className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Potholes Detected</p>
              </div>
              <div className="glass-panel p-10 text-center">
                <div className="text-6xl font-black text-safety-yellow mb-2 italic">
                  {allReports.filter(r => r.hazard === 'Broken Streetlight').length}
                </div>
                <p className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Dead Streetlights</p>
              </div>
              <div className="glass-panel p-10 text-center neon-glow-yellow">
                <div className="text-6xl font-black text-green-500 mb-2 italic">
                  {allReports.filter(r => r.status === 'Resolved').length}
                </div>
                <p className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Roads Improved</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
              <div className="glass-panel p-10 space-y-8">
                <h3 className="text-2xl font-black italic uppercase tracking-tighter flex items-center gap-3">
                  <Shield className="text-electric-blue" /> Authority Response Metrics
                </h3>
                <div className="space-y-6">
                  <div>
                    <div className="flex justify-between mb-2">
                      <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Response Rate</span>
                      <span className="text-sm font-black text-electric-blue">84%</span>
                    </div>
                    <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                      <div className="h-full bg-electric-blue w-[84%]"></div>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-2">
                      <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Citizen Engagement</span>
                      <span className="text-sm font-black text-safety-yellow">High</span>
                    </div>
                    <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                      <div className="h-full bg-safety-yellow w-[92%]"></div>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-2">
                      <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Avg. Repair Time</span>
                      <span className="text-sm font-black text-white">4.2 Days</span>
                    </div>
                    <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                      <div className="h-full bg-white w-[65%]"></div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="glass-panel p-10 relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:opacity-20 transition-opacity">
                  <AlertTriangle size={120} />
                </div>
                <h3 className="text-2xl font-black italic uppercase tracking-tighter mb-6">Precautionary Zones</h3>
                <p className="text-zinc-500 text-sm italic mb-8 leading-relaxed">
                  The following sectors are currently marked as <span className="text-safety-yellow font-black">PRECAUTIONARY</span> due to pending authority action or high hazard density.
                </p>
                <div className="space-y-4">
                  {[
                    { zone: "NH-66 Junction", reason: "Under Repair", color: "text-safety-yellow" },
                    { zone: "Main Street", reason: "Low Visibility", color: "text-zinc-400" },
                    { zone: "Bridge Road", reason: "Heavy Pothole Density", color: "text-red-500" }
                  ].map((z, i) => (
                    <div key={i} className="flex items-center justify-between p-4 bg-white/5 rounded-2xl border border-white/10">
                      <div className="flex items-center gap-4">
                        <div className={`w-2 h-2 rounded-full ${z.color.replace('text-', 'bg-')}`}></div>
                        <span className="text-xs font-black uppercase italic">{z.zone}</span>
                      </div>
                      <span className={`text-[8px] font-black uppercase tracking-widest ${z.color}`}>{z.reason}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <style>{`
        @keyframes bounce-slow {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-20px); }
        }
        .animate-bounce-slow {
          animation: bounce-slow 4s ease-in-out infinite;
        }
      `}</style>
    </div>
  );
}
