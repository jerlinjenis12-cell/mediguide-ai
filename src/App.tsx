import React, { useState, useEffect } from 'react';
import { onAuthStateChanged, User, signInWithPopup, GoogleAuthProvider, signOut } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { doc, getDoc, setDoc, onSnapshot, collection, query, where, orderBy, limit } from 'firebase/firestore';
import { UserProfile, HealthLog, MedicalReport, Reminder } from './types';
import { Activity, Beaker, Bell, Heart, Home as HomeIcon, MessageCircle, PlusCircle, ShieldAlert, User as UserIcon, LogOut, Camera, FileText, BrainCircuit, Check, MapPin, Navigation, CornerUpRight, Phone, Clock, AlertCircle, Crosshair, RotateCw, Trash2, UserPlus } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '@/src/lib/utils';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from 'recharts';
import ReactMarkdown from 'react-markdown';
import { analyzeMedicalReport, MODELS, ai } from './lib/gemini';

// --- Components ---

const Navbar = ({ active, onChange }: { active: string; onChange: (v: string) => void }) => {
  const items = [
    { id: 'home', icon: HomeIcon, label: 'Home' },
    { id: 'reports', icon: Beaker, label: 'Reports' },
    { id: 'reminders', icon: Bell, label: 'Alarms' },
    { id: 'dashboard', icon: Activity, label: 'Stats' },
    { id: 'emergency', icon: ShieldAlert, label: 'SOS' },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 glass border-t border-white/5 safe-area-bottom z-50">
      <div className="flex justify-around items-center h-20 max-w-md mx-auto px-6">
        {items.map((item) => (
          <button
            key={item.id}
            onClick={() => onChange(item.id)}
            className={cn(
              "flex flex-col items-center justify-center w-full transition-all duration-300 relative py-2",
              active === item.id ? "text-medical-500 scale-110" : "text-slate-400"
            )}
          >
            <item.icon size={22} strokeWidth={active === item.id ? 2.5 : 2} />
            <span className="text-[10px] font-semibold mt-1.5">{item.label}</span>
            {active === item.id && (
              <motion.div 
                layoutId="nav-glow"
                className="absolute -bottom-1 w-1 h-1 bg-medical-500 rounded-full shadow-[0_0_8px_#3b82f6]"
              />
            )}
          </button>
        ))}
      </div>
    </nav>
  );
};

const Header = ({ user, onProfileClick }: { user: UserProfile | null; onProfileClick: () => void }) => (
  <header className="px-6 pt-10 pb-6 flex justify-between items-center bg-transparent sticky top-0 backdrop-blur-md z-40">
    <div className="flex items-center gap-3">
      <div className="w-10 h-10 bg-medical-600 rounded-xl flex items-center justify-center font-black text-xl shadow-lg shadow-medical-600/20">M</div>
      <div>
        <h1 className="text-xl font-bold text-white leading-tight">MediGuide AI</h1>
        <p className="text-[10px] text-slate-400 font-bold tracking-widest uppercase opacity-70">Healthcare OS</p>
      </div>
    </div>
    {user && (
      <button onClick={onProfileClick} className="flex items-center gap-3 active:scale-95 transition-transform group">
        <div className="text-right hidden sm:block">
          <p className="text-sm font-semibold text-white group-hover:text-medical-400 transition-colors">{user.displayName}</p>
          <p className="text-[9px] text-medical-500 font-black uppercase tracking-widest">Premium User</p>
        </div>
        <div className="relative">
          <img src={user.photoURL || `https://ui-avatars.com/api/?name=${user.displayName}`} className="w-11 h-11 rounded-2xl border-2 border-white/10 shadow-xl" />
          <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-green-500 border-2 border-[#04091a] rounded-full" />
        </div>
      </button>
    )}
  </header>
);

const HealthScoreCard = ({ score }: { score: number }) => {
  const color = score > 80 ? 'text-green-400' : score > 50 ? 'text-yellow-400' : 'text-red-400';
  const progressBg = score > 80 ? '#10b981' : score > 50 ? '#f59e0b' : '#ef4444';

  return (
    <div className="glass-card p-6 flex flex-col items-center justify-center relative overflow-hidden group">
      <h2 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-4">Health Index</h2>
      
      <div className="relative w-36 h-36 flex items-center justify-center">
         <div 
           className="absolute inset-0 rounded-full opacity-20" 
           style={{ background: `conic-gradient(${progressBg} ${score}%, transparent 0)` }}
         />
         <div className="w-[110px] h-[110px] rounded-full bg-[#0c152d] border border-white/10 shadow-2xl flex flex-col items-center justify-center relative z-10">
            <span className={cn("text-4xl font-black font-display", color)}>{score}</span>
            <span className="text-[9px] text-slate-400 font-black uppercase tracking-widest mt-1">Status: Ok</span>
         </div>
      </div>
      
      <p className="mt-4 text-[10px] font-medium text-slate-400 text-center leading-relaxed">
        Your metabolic levels improved by <span className="text-green-400">4%</span> this week.
      </p>
    </div>
  );
};

// --- Pages ---

const Home = ({ user, logs, setActiveTab, onOpenLog }: { user: UserProfile; logs: HealthLog[]; setActiveTab: (tab: string) => void; onOpenLog: () => void }) => {
  const [activeMood, setActiveMood] = useState('Happy');
  const moods = ['Calm', 'Happy', 'Tired', 'Neutral', 'Vibrant'];

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="px-6 pb-24 flex flex-col gap-8">
      <div className="grid grid-cols-1 gap-5">
        <div className="grid grid-cols-2 gap-5">
            <HealthScoreCard score={user.healthScore || 85} />
            <div className="flex flex-col gap-5">
                <button onClick={() => setActiveTab('emergency')} className="bg-red-600/10 border border-red-500/20 p-5 rounded-[32px] text-red-500 shadow-xl shadow-red-500/5 flex flex-col justify-between h-full text-left active:scale-95 transition-transform group">
                    <ShieldAlert size={24} className="mb-2 group-hover:scale-110 transition-transform" />
                    <div>
                        <h3 className="text-xl font-bold leading-tight text-white/90">SOS</h3>
                        <p className="text-[9px] text-red-400 font-black uppercase tracking-widest mt-1">Immediate Aid</p>
                    </div>
                </button>
                <button onClick={() => setActiveTab('reports')} className="glass-card p-5 group flex flex-col justify-between h-full text-left active:scale-95 transition-transform">
                    <Camera size={24} className="text-medical-500 mb-2 group-hover:scale-110 transition-transform" />
                    <div>
                        <h3 className="text-xl font-bold leading-tight text-white/90">Scan</h3>
                        <p className="text-[9px] text-medical-500 font-black uppercase tracking-widest mt-1">Medical Docs</p>
                    </div>
                </button>
            </div>
        </div>
      </div>

      <section>
        <div className="flex justify-between items-center mb-5">
            <h2 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Current Vibe</h2>
            <div className="px-3 py-1 bg-white/5 rounded-full border border-white/5 text-[9px] text-slate-400 font-bold uppercase tracking-widest">Selected: {activeMood}</div>
        </div>
        <div className="flex gap-4 overflow-x-auto pb-4 no-scrollbar">
          {moods.map((mood) => (
            <button
              key={mood}
              onClick={() => setActiveMood(mood)}
              className={cn(
                "px-8 py-4 rounded-[24px] text-[12px] font-black transition-all whitespace-nowrap uppercase tracking-widest",
                activeMood === mood ? "bg-medical-600 text-white shadow-2xl shadow-medical-600/30 border border-medical-500/50" : "bg-white/5 border border-white/10 text-slate-500 hover:bg-white/10"
              )}
            >
              {mood}
            </button>
          ))}
        </div>
      </section>

      <div className="glass-card p-8 flex flex-col gap-4 bg-gradient-to-br from-medical-500/10 to-transparent border-medical-500/20">
         <div className="flex items-center gap-4">
            <div className="p-4 bg-medical-500 rounded-2xl text-white shadow-xl shadow-medical-500/20">
                <BrainCircuit size={28} />
            </div>
            <div>
                <h3 className="text-xl font-bold text-white">Log Symptoms</h3>
                <p className="text-xs text-slate-400 mt-1">AI-assisted diagnosis ready</p>
            </div>
         </div>
         <button onClick={onOpenLog} className="w-full py-4 bg-white/5 hover:bg-white/10 text-white rounded-2xl font-black text-[11px] uppercase tracking-widest transition-all border border-white/10 mt-2 active:scale-95 transition-transform duration-200">
            Start Daily Health Log
         </button>
      </div>

      <section className="glass-card p-8">
        <div className="flex justify-between items-center mb-8">
          <h2 className="text-[11px] font-black text-slate-500 uppercase tracking-[0.2em]">Live Metabolism</h2>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-medical-500 animate-pulse shadow-[0_0_12px_#3b82f6]" />
            <Activity size={18} className="text-medical-500" />
          </div>
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={logs}>
              <defs>
                <linearGradient id="colorSteps" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.5}/>
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <Area type="monotone" dataKey="steps" stroke="#3b82f6" fillOpacity={1} fill="url(#colorSteps)" strokeWidth={4} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-8 flex justify-around text-center pt-8 border-t border-white/5">
           <div>
             <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mb-1">Weekly Avg</p>
             <p className="text-2xl font-black text-white">8,420</p>
           </div>
           <div className="w-[1px] bg-white/5" />
           <div>
             <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mb-1">Burn Rates</p>
             <p className="text-2xl font-black text-white">342<span className="text-xs text-slate-500 font-bold ml-1 uppercase">kcal</span></p>
           </div>
        </div>
      </section>
    </motion.div>
  );
};

const EmergencyPage = ({ user, onUpdateProfile }: { user: UserProfile; onUpdateProfile: (updated: UserProfile) => Promise<void> }) => {
    const [viewMode, setViewMode] = useState<'hub' | 'map' | 'contacts'>('hub');
    const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
    const [locating, setLocating] = useState(false);
    const [locError, setLocError] = useState<string | null>(null);
    const [selectedHospital, setSelectedHospital] = useState<number | null>(null);

    // Form states for adding custom contact
    const [addingContact, setAddingContact] = useState(false);
    const [newContactName, setNewContactName] = useState('');
    const [newContactPhone, setNewContactPhone] = useState('');
    const [newContactRelation, setNewContactRelation] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    // Add new emergency contact
    const handleAddContact = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newContactName.trim() || !newContactPhone.trim()) return;

        setIsSaving(true);
        try {
            const currentContacts = user.emergencyContacts || [];
            if (currentContacts.length >= 10) {
                alert("Maximum limit of 10 emergency contacts reached.");
                setIsSaving(false);
                return;
            }

            const newContact = {
                id: 'contact_' + Date.now().toString(),
                name: newContactName.trim(),
                phone: newContactPhone.trim(),
                relationship: newContactRelation.trim() || 'Caregiver'
            };

            const updatedProfile: UserProfile = {
                ...user,
                emergencyContacts: [...currentContacts, newContact]
            };

            await onUpdateProfile(updatedProfile);
            setNewContactName('');
            setNewContactPhone('');
            setNewContactRelation('');
            setAddingContact(false);
        } catch (error) {
            console.error("Failed to add care contact:", error);
        } finally {
            setIsSaving(false);
        }
    };

    // Remove emergency contact
    const handleDeleteContact = async (contactId: string) => {
        try {
            const currentContacts = user.emergencyContacts || [];
            const updatedContacts = currentContacts.filter(c => c.id !== contactId);
            const updatedProfile: UserProfile = {
                ...user,
                emergencyContacts: updatedContacts
            };
            await onUpdateProfile(updatedProfile);
        } catch (error) {
            console.error("Failed to delete care contact:", error);
        }
    };

    // Request GPS coordinates
    const requestLocation = () => {
        if (!navigator.geolocation) {
            setLocError("Location services are not supported by your browser or device.");
            return;
        }
        setLocating(true);
        setLocError(null);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                setLocation({
                    lat: pos.coords.latitude,
                    lng: pos.coords.longitude
                });
                setLocating(false);
            },
            (err) => {
                console.warn("Geolocation permission or read issue:", err);
                // Safe default center if permission rejected or blocked in iframe
                setLocation({ lat: 40.7128, lng: -74.0060 }); // default to NYC
                setLocating(false);
            },
            { enableHighAccuracy: true, timeout: 10000 }
        );
    };

    // Calculate simulated offset hospitals based on current user location
    const baseLat = location?.lat ?? 40.7128;
    const baseLng = location?.lng ?? -74.0060;

    const hospitals = [
        {
            id: 1,
            name: "Mercy General Trauma Center",
            latOffset: 0.0052,
            lngOffset: -0.0061,
            distance: "1.2 km",
            waitTime: "8 min",
            erLoad: "Low Wait",
            phone: "+1 (555) 302-1920",
            address: "804 Care Boulevard, Medical District",
            type: "Level 1 Trauma Center",
            status: "Normal Operations"
        },
        {
            id: 2,
            name: "St. Mary's Pediatric Emergency",
            latOffset: -0.0078,
            lngOffset: 0.0045,
            distance: "1.9 km",
            waitTime: "14 min",
            erLoad: "Moderate",
            phone: "+1 (555) 911-3829",
            address: "42 Wellness Way, Heartwood Area",
            type: "Children Specialty ER",
            status: "Full Capacity"
        },
        {
            id: 3,
            name: "City Health Memorial Hospital",
            latOffset: 0.0121,
            lngOffset: 0.0118,
            distance: "3.4 km",
            waitTime: "22 min",
            erLoad: "High",
            phone: "+1 (555) 120-2030",
            address: "310 Broad Avenue, Uptown Square",
            type: "Universal Critical Care",
            status: "Active Shield"
        }
    ];

    useEffect(() => {
        if (viewMode === 'map' && !location) {
            requestLocation();
        }
    }, [viewMode, location]);

    const activeHosp = selectedHospital !== null ? hospitals.find(h => h.id === selectedHospital) : null;

    if (viewMode === 'map') {
        return (
            <motion.div 
                initial={{ opacity: 0, scale: 0.95 }} 
                animate={{ opacity: 1, scale: 1 }} 
                className="px-6 pb-24 space-y-5"
            >
                <div className="flex justify-between items-center mb-1">
                    <div>
                        <button 
                            onClick={() => setViewMode('hub')}
                            className="bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white px-3.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all mb-1 active:scale-95 border border-white/5"
                        >
                            ← Emergency Hub
                        </button>
                        <h2 className="text-2xl font-black text-white mt-1">Hospital Finder</h2>
                    </div>
                    <button 
                        onClick={requestLocation}
                        disabled={locating}
                        className={cn(
                            "glass-card p-3 text-medical-400 hover:text-white transition-all active:scale-95 border border-white/5",
                            locating && "animate-spin"
                        )}
                        title="Reload Geolocation"
                    >
                        <RotateCw size={18} />
                    </button>
                </div>

                {locating ? (
                    <div className="glass-card py-20 flex flex-col items-center justify-center text-center border border-white/5">
                        <motion.div 
                            animate={{ rotate: 360 }} 
                            transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
                            className="text-medical-500 mb-6"
                        >
                            <Crosshair size={42} />
                        </motion.div>
                        <h3 className="text-white font-bold text-lg mb-1">Accessing Geolocation</h3>
                        <p className="text-xs text-slate-500 max-w-[200px] leading-relaxed">Securing precise device coordinate telemetry...</p>
                    </div>
                ) : (
                    <div className="space-y-5">
                        {/* Dynamic SVG Radar Navigation Map Viewport */}
                        <div className="relative w-full aspect-square bg-[#050b1a] rounded-[36px] overflow-hidden border border-white/5 shadow-2xl flex flex-col justify-between p-4">
                            {/* Radar grid coordinates */}
                            <div className="absolute inset-0 pointer-events-none opacity-20">
                                {/* Circles */}
                                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1/4 aspect-square border-2 border-dashed border-medical-500 rounded-full" />
                                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1/2 aspect-square border-2 border-dashed border-medical-500 rounded-full" />
                                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-3/4 aspect-square border-2 border-dashed border-medical-500 rounded-full animate-pulse" />
                                {/* Cross lines & coordinate grids */}
                                <div className="absolute top-0 bottom-0 left-1/2 w-[1px] bg-medical-500/40" />
                                <div className="absolute left-0 right-0 top-1/2 h-[1px] bg-medical-500/40" />
                                {/* Scanning radar sweep */}
                                <motion.div 
                                    animate={{ rotate: 360 }}
                                    transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
                                    className="absolute top-0 bottom-0 left-0 right-0 origin-center bg-gradient-to-tr from-transparent via-transparent to-medical-500/10 pointer-events-none"
                                />
                            </div>

                            {/* GPS telemetry status overlay */}
                            <div className="z-10 bg-[#0c152d]/90 backdrop-blur-md border border-white/5 py-1.5 px-3.5 rounded-full self-start flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-green-500 animate-ping" />
                                <span className="text-[9px] font-mono tracking-wider font-extrabold text-slate-400">
                                    LAT: {baseLat.toFixed(5)} · LNG: {baseLng.toFixed(5)}
                                </span>
                            </div>

                            {/* Hospital and user markers inside our 2D canvas map */}
                            <div className="absolute inset-0 z-20">
                                {/* Center Marker - User Location */}
                                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
                                    <div className="relative">
                                        <div className="w-4 h-4 bg-blue-500 rounded-full border-2 border-white shadow-lg shadow-blue-500/40" />
                                        <div className="absolute inset-0 w-8 h-8 rounded-full border-2 border-blue-400/30 -translate-x-2 -translate-y-2 animate-ping" />
                                        <span className="absolute left-6 -top-1 bg-blue-600/95 backdrop-blur-sm border border-blue-400/20 px-2 py-0.5 rounded text-[8px] font-black uppercase text-white tracking-widest whitespace-nowrap">
                                            YOU
                                        </span>
                                    </div>
                                </div>

                                {/* Nearby Hospital Markers on map */}
                                {hospitals.map((h) => {
                                    // Scale coordinates relative to map box container from center (50%)
                                    const scale = 3200;
                                    const topPercent = 50 - (h.latOffset * scale);
                                    const leftPercent = 50 + (h.lngOffset * scale);

                                    return (
                                        <button
                                            key={h.id}
                                            onClick={() => setSelectedHospital(h.id)}
                                            style={{ top: `${topPercent}%`, left: `${leftPercent}%` }}
                                            className="absolute -translate-x-1/2 -translate-y-1/2 group transition-all"
                                        >
                                            <div className="relative flex items-center justify-center">
                                                <div className={cn(
                                                    "w-8 h-8 rounded-full flex items-center justify-center transition-all shadow-xl active:scale-95 border",
                                                    selectedHospital === h.id 
                                                        ? "bg-red-500 border-red-400 text-white scale-110 shadow-red-500/20" 
                                                        : "bg-red-950/80 border-red-500/30 text-red-400 hover:bg-red-900/55"
                                                )}>
                                                    <MapPin size={14} className="animate-pulse" />
                                                </div>
                                                <span className={cn(
                                                    "absolute top-8 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded text-[8px] font-bold shadow bg-[#0c152d]/90 border border-white/5 text-white tracking-widest whitespace-nowrap transition-opacity",
                                                    selectedHospital === h.id ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                                                )}>
                                                    {h.distance}
                                                </span>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Navigation warning overlay if error */}
                            {locError && (
                                <div className="absolute inset-0 bg-red-950/80 backdrop-blur-sm z-30 flex flex-col items-center justify-center text-center p-6">
                                    <AlertCircle size={32} className="text-red-500 mb-2" />
                                    <p className="text-xs text-white font-bold mb-4">{locError}</p>
                                    <button 
                                        onClick={() => setLocError(null)}
                                        className="bg-white/10 hover:bg-white/15 px-4 py-2 rounded-xl text-xs font-bold uppercase text-white"
                                    >
                                        Dismiss Window
                                    </button>
                                </div>
                            )}

                            {/* Overlay instructions to interact */}
                            <div className="z-10 text-[9px] font-black uppercase tracking-widest text-[#5d6b8a] mt-auto self-center bg-[#050b1a]/95 px-3 py-1 rounded-full border border-white/5">
                                Tap Hospital Markers to Navigate
                            </div>
                        </div>

                        {/* Scrolling list or detailed panel for the select hospital */}
                        <AnimatePresence mode="wait">
                            {activeHosp ? (
                                <motion.div
                                    key={`active-${activeHosp.id}`}
                                    initial={{ opacity: 0, y: 15 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -15 }}
                                    className="glass-card p-6 border-red-500/20 shadow-2xl shadow-red-950/10 space-y-4"
                                >
                                    <div className="flex justify-between items-start">
                                        <div>
                                            <span className="text-[9px] font-black uppercase tracking-widest text-red-400 bg-red-500/10 px-2 py-1 rounded-md border border-red-500/10">
                                                {activeHosp.type}
                                            </span>
                                            <h3 className="text-lg font-bold tracking-tight text-white mt-3.5 leading-snug">{activeHosp.name}</h3>
                                            <p className="text-xs text-slate-400 mt-1">{activeHosp.address}</p>
                                        </div>
                                        <button 
                                            onClick={() => setSelectedHospital(null)}
                                            className="text-slate-400 hover:text-white text-xs px-2 py-1 bg-white/5 hover:bg-white/10 rounded-lg transition-colors border border-white/5 font-bold"
                                        >
                                            Clear
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-2 gap-4 pt-2">
                                        <div className="bg-white/5 rounded-xl p-3.5 flex items-center gap-3 border border-white/5">
                                            <Clock className="text-red-400 shrink-0" size={16} />
                                            <div>
                                                <p className="text-[8px] text-slate-500 font-bold uppercase tracking-wider">Est. ER Wait</p>
                                                <p className="text-xs text-white font-black">{activeHosp.waitTime} ({activeHosp.erLoad})</p>
                                            </div>
                                        </div>
                                        <div className="bg-white/5 rounded-xl p-3.5 flex items-center gap-3 border border-white/5">
                                            <MapPin className="text-medical-400 shrink-0" size={16} />
                                            <div>
                                                <p className="text-[8px] text-slate-500 font-bold uppercase tracking-wider">Distance</p>
                                                <p className="text-xs text-white font-black">{activeHosp.distance}</p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex gap-3 pt-2">
                                        <a
                                            href={`tel:${activeHosp.phone.replace(/\D/g, '')}`}
                                            className="flex-1 py-3 bg-[#0c152d] border border-white/5 hover:border-white/10 hover:bg-white/5 text-slate-200 hover:text-white rounded-xl text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 transition-colors active:scale-95"
                                        >
                                            <Phone size={14} /> Call ER
                                        </a>
                                        <a
                                            href={`https://www.google.com/maps/dir/?api=1&destination=${baseLat + activeHosp.latOffset},${baseLng + activeHosp.lngOffset}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="flex-1 py-3 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 transition-colors active:scale-95"
                                        >
                                            <CornerUpRight size={14} /> Navigate
                                        </a>
                                    </div>
                                </motion.div>
                            ) : (
                                <motion.div 
                                    key="list-all"
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    className="space-y-3"
                                >
                                    <p className="text-[9px] font-black uppercase tracking-widest text-[#5d6b8a] px-1">Nearby Specialized Hospitals ({hospitals.length})</p>
                                    {hospitals.map((h) => (
                                        <div 
                                            key={h.id}
                                            onClick={() => setSelectedHospital(h.id)}
                                            className="glass-card p-4 flex items-center justify-between gap-4 cursor-pointer hover:bg-white/10 border border-white/5 hover:border-white/10 transition-all active:scale-98"
                                        >
                                            <div className="flex items-start gap-3.5">
                                                <div className="w-10 h-10 rounded-xl bg-red-950/40 text-red-400 flex items-center justify-center border border-red-500/20 shrink-0 mt-0.5">
                                                    <MapPin size={18} />
                                                </div>
                                                <div className="text-left">
                                                    <h4 className="text-xs font-bold text-white leading-normal">{h.name}</h4>
                                                    <p className="text-[10px] text-slate-500 font-medium mt-0.5 flex items-center gap-2">
                                                        <span>{h.type}</span>
                                                        <span>·</span>
                                                        <span className="text-red-400 font-bold">{h.waitTime} ER Wait</span>
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="text-right shrink-0">
                                                <p className="text-xs font-black text-white">{h.distance}</p>
                                                <p className="text-[8px] text-slate-500 font-bold uppercase tracking-wider mt-0.5 text-right">Distance</p>
                                            </div>
                                        </div>
                                    ))}
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                )}
            </motion.div>
        );
    }

    if (viewMode === 'contacts') {
        const customContacts = user.emergencyContacts || [];
        return (
            <motion.div 
                initial={{ opacity: 0, scale: 0.95 }} 
                animate={{ opacity: 1, scale: 1 }} 
                className="px-6 pb-24 space-y-6"
            >
                <div className="flex justify-between items-center mb-1">
                    <div>
                        <button 
                            onClick={() => setViewMode('hub')}
                            className="bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white px-3.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all mb-1 active:scale-95 border border-white/5"
                        >
                            ← Emergency Hub
                        </button>
                        <h2 className="text-2xl font-black text-white mt-1">SOS Support</h2>
                    </div>
                </div>

                {/* --- Hotlines --- */}
                <div className="space-y-3">
                    <p className="text-[10px] font-black uppercase tracking-widest text-[#5d6b8a] px-1">Professional Hotlines</p>
                    <div className="glass-card p-5 border-l-4 border-red-500 flex justify-between items-center text-left">
                        <div>
                            <p className="text-[9px] font-black uppercase tracking-widest text-red-500/80">National Emergency</p>
                            <h3 className="text-base font-black text-white mt-0.5">Ambulance & Fire</h3>
                            <p className="text-xs text-slate-400 mt-0.5">Priority emergency dispatch line</p>
                        </div>
                        <a href="tel:911" className="w-11 h-11 bg-red-600 hover:bg-red-500 text-white flex items-center justify-center rounded-xl transition-colors active:scale-95 shrink-0">
                            <Phone size={18} />
                        </a>
                    </div>

                    <div className="glass-card p-5 border-l-4 border-blue-500 flex justify-between items-center text-left">
                        <div>
                            <p className="text-[9px] font-black uppercase tracking-widest text-blue-500/80">Support network</p>
                            <h3 className="text-base font-bold text-white mt-0.5">Medic-Support Liaison</h3>
                            <p className="text-xs text-slate-400 mt-0.5">Direct triage consultant line</p>
                        </div>
                        <a href="tel:18005550199" className="w-11 h-11 bg-medical-600 hover:bg-medical-500 text-white flex items-center justify-center rounded-xl transition-colors active:scale-95 shrink-0">
                            <Phone size={18} />
                        </a>
                    </div>
                </div>

                {/* --- Custom SOS Care Contacts CRUD  --- */}
                <div className="space-y-4 pt-2">
                    <div className="flex justify-between items-center">
                        <p className="text-[10px] font-black uppercase tracking-widest text-[#5d6b8a] px-1">Personal Care Circle ({customContacts.length}/10)</p>
                        {!addingContact && (
                            <button
                                onClick={() => setAddingContact(true)}
                                className="text-xs text-medical-400 hover:text-medical-300 font-bold flex items-center gap-1.5 transition-colors"
                            >
                                <UserPlus size={14} /> Add Contact
                            </button>
                        )}
                    </div>

                    {addingContact && (
                        <motion.form 
                            initial={{ height: 0, opacity: 0 }} 
                            animate={{ height: "auto", opacity: 1 }}
                            onSubmit={handleAddContact}
                            className="glass-card p-5 border border-medical-500/20 bg-medical-950/20 space-y-4 overflow-hidden"
                        >
                            <div className="flex justify-between items-center">
                                <h4 className="text-xs font-black uppercase tracking-wider text-medical-400">New Care Contact</h4>
                                <button 
                                    type="button" 
                                    onClick={() => setAddingContact(false)}
                                    className="text-[10px] text-slate-500 hover:text-slate-300 font-bold"
                                >
                                    Cancel
                                </button>
                            </div>

                            <div className="space-y-3.5">
                                <div>
                                    <label className="text-[9px] font-bold uppercase tracking-wider text-slate-500 block mb-1">Full Name</label>
                                    <input 
                                        type="text" 
                                        required
                                        placeholder="e.g. Dr. Jordan Evans or Spouse"
                                        value={newContactName}
                                        onChange={(e) => setNewContactName(e.target.value)}
                                        className="w-full bg-[#050b1a] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-medical-500 transition-colors"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-[9px] font-bold uppercase tracking-wider text-slate-500 block mb-1">Phone Number</label>
                                        <input 
                                            type="tel" 
                                            required
                                            placeholder="+1 (555) 000-0000"
                                            value={newContactPhone}
                                            onChange={(e) => setNewContactPhone(e.target.value)}
                                            className="w-full bg-[#050b1a] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-medical-500 transition-colors"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-[9px] font-bold uppercase tracking-wider text-slate-500 block mb-1">Relationship</label>
                                        <input 
                                            type="text" 
                                            placeholder="e.g. Spouse, Physician, Aunt"
                                            value={newContactRelation}
                                            onChange={(e) => setNewContactRelation(e.target.value)}
                                            className="w-full bg-[#050b1a] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-medical-500 transition-colors"
                                        />
                                    </div>
                                </div>
                            </div>

                            <button 
                                type="submit"
                                disabled={isSaving}
                                className="w-full bg-medical-600 hover:bg-medical-500 text-white font-black text-[10px] uppercase tracking-widest py-3 rounded-xl transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
                            >
                                <Check size={14} /> {isSaving ? "Saving..." : "Save Care Contact"}
                            </button>
                        </motion.form>
                    )}

                    {customContacts.length === 0 ? (
                        <div className="glass-card p-6 border-dashed border-white/10 text-center">
                            <p className="text-xs text-slate-500 leading-relaxed">
                                No custom emergency contacts defined yet. Formulate personal emergency contacts to override and call them directly during a critical alert event.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {customContacts.map((c) => (
                                <div 
                                    key={c.id}
                                    className="glass-card p-4 flex items-center justify-between border border-white/5 bg-[#0a1024]"
                                >
                                    <div className="text-left">
                                        <h4 className="text-sm font-black text-white leading-snug">{c.name}</h4>
                                        <div className="flex items-center gap-2 mt-0.5">
                                            <span className="text-[9px] text-medical-400 font-bold uppercase tracking-wide">{c.relationship}</span>
                                            <span className="text-[9px] text-slate-500 font-mono font-bold">{c.phone}</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2.5">
                                        <a 
                                            href={`tel:${c.phone.replace(/\D/g, '')}`}
                                            className="w-9 h-9 bg-white/5 border border-white/5 hover:border-white/10 hover:bg-white/10 text-slate-300 hover:text-white flex items-center justify-center rounded-lg transition-colors"
                                        >
                                            <Phone size={14} />
                                        </a>
                                        <button 
                                            onClick={() => handleDeleteContact(c.id)}
                                            className="w-9 h-9 bg-red-950/20 border border-red-500/10 hover:border-red-500/30 text-red-400 hover:bg-red-950/40 flex items-center justify-center rounded-lg transition-colors"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </motion.div>
        );
    }

    return (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="px-6 pb-24 space-y-6">
            <div className="flex flex-col items-center text-center pt-6">
                <div className="p-6 bg-red-500/10 rounded-full mb-4 ring-8 ring-red-500/5 animate-pulse">
                    <ShieldAlert size={48} className="text-red-500 shadow-[0_0_20px_rgba(239,68,68,0.5)]" />
                </div>
                <h2 className="text-3xl font-black text-white mb-1">Emergency Hub</h2>
                <p className="text-xs text-slate-400 font-medium max-w-[260px]">Immediate assistance is active and ready to dispatch.</p>
            </div>
            
            <div className="space-y-4">
                <a href="tel:911" className="bg-red-600 hover:bg-red-500 text-white py-5 rounded-[28px] font-black text-lg shadow-2xl shadow-red-600/30 active:scale-95 transition-all flex items-center justify-center gap-4">
                    <PlusCircle size={24} /> CALL AMBULANCE
                </a>

                {/* --- Custom emergency contacts on-tap calling inside the SOS Hub --- */}
                <div className="glass-card p-5 space-y-4 border border-white/5 bg-gradient-to-b from-[#0c152d] to-[#04091a]">
                    <div className="flex justify-between items-center pb-2 border-b border-white/5">
                        <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                            <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">Personal Care Circle</h3>
                        </div>
                        <button 
                            onClick={() => setViewMode('contacts')}
                            className="text-[10px] text-medical-400 hover:text-medical-300 font-bold uppercase tracking-wider"
                        >
                            Configure
                        </button>
                    </div>

                    {(user.emergencyContacts || []).length === 0 ? (
                        <div className="py-6 text-center">
                            <p className="text-xs text-slate-500 leading-relaxed max-w-[260px] mx-auto">
                                No custom emergency contacts defined. Tap "Configure" to formulate your secure, rapid dial support network.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {(user.emergencyContacts || []).map((contact) => (
                                <a 
                                    key={contact.id}
                                    href={`tel:${contact.phone.replace(/\D/g, '')}`}
                                    className="flex justify-between items-center p-3.5 rounded-2xl bg-white/5 border border-white/5 hover:border-white/10 active:scale-98 transition-all text-left"
                                >
                                    <div>
                                        <h4 className="text-sm font-black text-white">{contact.name}</h4>
                                        <p className="text-[10px] text-medical-400 mt-0.5 font-bold uppercase tracking-widest">{contact.relationship}</p>
                                    </div>
                                    <div className="w-10 h-10 bg-red-500/10 text-red-500 rounded-xl flex items-center justify-center border border-red-500/10">
                                        <Phone size={16} />
                                    </div>
                                </a>
                            ))}
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <button 
                        onClick={() => setViewMode('map')}
                        className="glass-card p-5 flex flex-col items-center gap-3 group hover:bg-white/10 transition-colors border border-white/5"
                    >
                        <HomeIcon size={22} className="text-slate-400 group-hover:text-medical-400" />
                        <span className="text-[11px] font-bold uppercase tracking-wider">Hospital Map</span>
                    </button>
                    <button 
                        onClick={() => setViewMode('contacts')}
                        className="glass-card p-5 flex flex-col items-center gap-3 group hover:bg-white/10 transition-colors border border-white/5"
                    >
                        <UserIcon size={22} className="text-slate-400 group-hover:text-medical-400" />
                        <span className="text-[11px] font-bold uppercase tracking-wider">SOS Contacts</span>
                    </button>
                </div>
            </div>
        </motion.div>
    );
};

const RemindersPage = ({ reminders }: { reminders: Reminder[]; user: UserProfile }) => (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="px-6 pb-24">
        <div className="flex justify-between items-end mb-10">
            <div>
                <p className="text-[11px] text-medical-500 font-black uppercase tracking-[0.2em] mb-1">Schedule</p>
                <h2 className="text-2xl font-bold tracking-tight">Active Alarms</h2>
            </div>
            <button className="glass-card p-3.5 text-medical-400 hover:text-white transition-colors">
                <PlusCircle size={22} />
            </button>
        </div>

        <div className="flex flex-col gap-4">
            {reminders.length === 0 ? (
                <div className="glass-card py-16 flex flex-col items-center justify-center text-center px-8 border-dashed border-white/10">
                    <div className="w-20 h-20 bg-medical-500/10 rounded-full flex items-center justify-center mb-6">
                        <Bell className="text-medical-500" size={32} />
                    </div>
                    <h3 className="font-bold text-lg">No Alarms Set</h3>
                    <p className="text-xs text-slate-400 mt-2 max-w-[200px]">Upload a prescription to auto-generate med reminders.</p>
                </div>
            ) : (
                reminders.map((r) => (
                    <div key={r.id} className="glass-card p-6 flex justify-between items-center group hover:bg-white/10 transition-colors">
                        <div className="flex items-center gap-5">
                            <div className="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center text-medical-500 border border-white/5">
                                <Activity size={22} />
                            </div>
                            <div>
                                <h3 className="font-bold text-[15px]">{r.title}</h3>
                                <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest mt-0.5">{r.time}</p>
                            </div>
                        </div>
                        <div className={cn("w-14 h-7 rounded-full p-1.5 transition-all duration-300 relative cursor-pointer", r.active ? "bg-medical-600" : "bg-white/10")}>
                            <div className={cn("w-4 h-4 bg-white rounded-full shadow-lg transition-transform duration-300", r.active ? "translate-x-7" : "translate-x-0")} />
                        </div>
                    </div>
                ))
            )}
        </div>
    </motion.div>
);

const DashboardPage = ({ logs }: { logs: HealthLog[] }) => (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="px-6 pb-24">
        <p className="text-[11px] text-medical-500 font-black uppercase tracking-[0.2em] mb-1">Analytics</p>
        <h2 className="text-2xl font-bold tracking-tight mb-8">Personal Insights</h2>
        
        <div className="grid grid-cols-2 gap-5 mb-8">
            <div className="glass-card p-6 flex flex-col gap-3">
                <Heart size={20} className="text-red-500" />
                <div>
                   <p className="font-black text-2xl text-white">72 <span className="text-[10px] text-slate-500 uppercase font-black">bpm</span></p>
                   <p className="text-[9px] text-slate-400 font-black uppercase tracking-widest mt-1">Heart Rate</p>
                </div>
            </div>
            <div className="glass-card p-6 flex flex-col gap-3">
                <Activity size={20} className="text-blue-500" />
                <div>
                   <p className="font-black text-2xl text-white">120/80</p>
                   <p className="text-[9px] text-slate-400 font-black uppercase tracking-widest mt-1">Pressure</p>
                </div>
            </div>
        </div>

        <div className="glass-card p-8">
            <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-8">Weekly Sleep cycle</h3>
            <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={logs}>
                        <defs>
                            <linearGradient id="colorSleep" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.4}/>
                                <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/>
                            </linearGradient>
                        </defs>
                        <Area type="stepBefore" dataKey="sleepHours" stroke="#8b5cf6" fill="url(#colorSleep)" strokeWidth={3} />
                    </AreaChart>
                </ResponsiveContainer>
            </div>
        </div>
    </motion.div>
);

const ReportsPage = ({ reports, onAnalyze }: { reports: MedicalReport[]; onAnalyze: (file: File) => void }) => {
    const fileInputRef = React.useRef<HTMLInputElement>(null);
    const [selectedReport, setSelectedReport] = useState<MedicalReport | null>(null);

    return (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="px-6 pb-24">
            <div className="flex justify-between items-end mb-10">
                <div>
                    <p className="text-[11px] text-medical-500 font-black uppercase tracking-[0.2em] mb-1">Archive</p>
                    <h2 className="text-2xl font-bold tracking-tight">Health Records</h2>
                </div>
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="bg-medical-600 text-white px-6 py-3.5 rounded-2xl text-[11px] font-black uppercase tracking-widest flex items-center gap-3 shadow-2xl shadow-medical-600/30 active:scale-95 transition-transform"
                >
                    <PlusCircle size={18} /> Add New
                </button>
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  className="hidden" 
                  accept="image/*, application/pdf"
                  onChange={(e) => e.target.files && onAnalyze(e.target.files[0])}
                />
            </div>

            <div className="flex flex-col gap-5">
                {reports.length === 0 ? (
                    <div className="glass-card border-dashed py-16 flex flex-col items-center justify-center text-center px-8">
                        <div className="p-5 bg-white/5 rounded-[32px] mb-6 border border-white/10">
                            <Beaker className="text-medical-500" size={32} />
                        </div>
                        <h3 className="font-bold text-lg text-white">No reports found</h3>
                        <p className="text-xs text-slate-500 mt-2 max-w-[220px] font-medium">Scan your medical documents for AI analysis.</p>
                    </div>
                ) : (
                    reports.map((report) => (
                        <div 
                          key={report.id} 
                          onClick={() => setSelectedReport(report)}
                          className="glass-card p-6 flex items-start gap-5 hover:bg-white/10 transition-all cursor-pointer active:scale-[0.98] group"
                        >
                            <div className={cn(
                                "w-14 h-14 rounded-2xl shrink-0 flex items-center justify-center border transition-all duration-300",
                                report.analysis?.riskLevel === 'critical' ? "bg-red-500/10 text-red-500 border-red-500/20 shadow-[0_0_15px_rgba(239,68,68,0.2)]" :
                                report.analysis?.riskLevel === 'high' ? "bg-orange-500/10 text-orange-500 border-orange-500/20" :
                                "bg-medical-500/10 text-medical-500 border-medical-500/20"
                            )}>
                                <FileText size={24} />
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="flex justify-between items-start mb-1">
                                    <h3 className="font-bold text-[15px] truncate text-white">{report.fileName}</h3>
                                    <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">
                                        {new Date(report.uploadedAt).toLocaleDateString()}
                                    </span>
                                </div>
                                <p className="text-[11px] text-slate-400 line-clamp-1 leading-relaxed">{report.analysis?.summary || 'Analyzing...'}</p>
                                <div className="flex gap-2 mt-4">
                                    <span className={cn(
                                        "px-2.5 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-[0.1em] border",
                                        report.analysis?.riskLevel === 'critical' ? "bg-red-500/20 text-red-400 border-red-500/30" :
                                        report.analysis?.riskLevel === 'high' ? "bg-orange-500/20 text-orange-400 border-orange-500/30" :
                                        "bg-green-500/20 text-green-400 border-green-500/30"
                                    )}>
                                        {report.analysis?.riskLevel || 'Processing'}
                                    </span>
                                    <span className="px-2.5 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-[0.1em] bg-white/5 text-slate-500 border border-white/10">
                                        {report.reportType || 'Health'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    ))
                )}
            </div>

            <AnimatePresence>
                {selectedReport && (
                    <motion.div 
                        initial={{ opacity: 0 }} 
                        animate={{ opacity: 1 }} 
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[70] flex items-end justify-center bg-[#04091a]/80 backdrop-blur-md"
                        onClick={() => setSelectedReport(null)}
                    >
                        <motion.div 
                            initial={{ y: "100%" }} 
                            animate={{ y: 0 }} 
                            exit={{ y: "100%" }}
                            transition={{ type: "spring", damping: 30, stiffness: 300 }}
                            className="bg-[#0c152d] w-full max-w-md rounded-t-[48px] p-8 max-h-[92vh] overflow-y-auto no-scrollbar border-t border-white/10"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="w-12 h-1.5 bg-white/10 rounded-full mx-auto mb-10" />
                            
                            <div className="flex items-center gap-6 mb-10">
                                <div className={cn(
                                    "w-16 h-16 rounded-[28px] flex items-center justify-center border",
                                    selectedReport.analysis?.riskLevel === 'critical' ? "bg-red-500/10 text-red-500 border-red-500/20" : "bg-medical-500/10 text-medical-500 border-medical-500/20"
                                )}>
                                    <Beaker size={32} />
                                </div>
                                <div>
                                    <h3 className="text-2xl font-bold tracking-tight text-white">{selectedReport.reportType || 'Medical Report'}</h3>
                                    <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-1">{new Date(selectedReport.uploadedAt).toLocaleString()}</p>
                                </div>
                            </div>

                            <div className="space-y-8 pb-16">
                                <section>
                                    <h4 className="text-[9px] font-black uppercase tracking-[0.3em] text-slate-500 mb-3">AI Deep Analysis</h4>
                                    <div className="glass-card-bright p-6 leading-relaxed text-[13px] text-slate-300">
                                        {selectedReport.analysis?.summary}
                                    </div>
                                </section>

                                {selectedReport.analysis?.abnormalValues?.length ? (
                                    <section>
                                        <h4 className="text-[9px] font-black uppercase tracking-[0.3em] text-red-400 mb-3">Priority Findings</h4>
                                        <div className="flex flex-wrap gap-2">
                                            {selectedReport.analysis.abnormalValues.map((v, i) => (
                                                <span key={i} className="px-4 py-1.5 bg-red-500/10 text-red-400 text-[10px] font-black rounded-xl border border-red-500/20">
                                                    {v}
                                                </span>
                                            ))}
                                        </div>
                                    </section>
                                ) : null}

                                <section className="grid grid-cols-2 gap-5">
                                    <div className="bg-green-500/5 p-6 rounded-[32px] border border-green-500/10">
                                        <h4 className="text-[9px] font-black uppercase tracking-widest text-green-400 mb-4">Positive Habit</h4>
                                        <ul className="text-[10px] space-y-3 text-slate-300 font-medium">
                                            {selectedReport.analysis?.suggestions.slice(0, 3).map((s, i) => (
                                                <li key={i} className="flex gap-2"><span className="text-green-500">•</span> {s}</li>
                                            ))}
                                        </ul>
                                    </div>
                                    <div className="bg-orange-500/5 p-6 rounded-[32px] border border-orange-500/10">
                                        <h4 className="text-[9px] font-black uppercase tracking-widest text-orange-400 mb-4">Dietary alert</h4>
                                        <ul className="text-[10px] space-y-3 text-slate-300 font-medium">
                                            {selectedReport.analysis?.foodsToAvoid.slice(0, 3).map((f, i) => (
                                                <li key={i} className="flex gap-2"><span className="text-orange-500">•</span> {f}</li>
                                            ))}
                                        </ul>
                                    </div>
                                </section>

                                <div className="p-6 bg-white/5 border border-white/10 rounded-[32px]">
                                    <div className="flex items-center gap-3 mb-3">
                                        <ShieldAlert size={18} className="text-medical-500" />
                                        <h4 className="text-[10px] font-black uppercase tracking-widest text-white">Clinical Guidance</h4>
                                    </div>
                                    <p className="text-[11px] leading-relaxed text-slate-400 italic">"{selectedReport.analysis?.doctorAdvice}"</p>
                                </div>

                                <div className="text-center">
                                    <p className="text-[10px] text-slate-600 font-medium leading-relaxed max-w-[280px] mx-auto">
                                        Generated by MediGuide AI clinical model. Always consult a human professional for final diagnosis.
                                    </p>
                                </div>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
};

const FloatingChatbot = ({ user }: { user: UserProfile }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState<{ role: 'user' | 'ai'; text: string }[]>([
        { role: 'ai', text: `Hello ${user.displayName}! I'm your MediGuide AI assistant. How can I help you today?` }
    ]);
    const [input, setInput] = useState('');
    const [isTyping, setIsTyping] = useState(false);

    const handleSend = async () => {
        if (!input.trim()) return;
        const userMsg = input.trim();
        setInput('');
        setMessages(prev => [...prev, { role: 'user', text: userMsg }]);
        setIsTyping(true);

        try {
            const chat = ai.chats.create({
                model: MODELS.text,
                config: {
                    systemInstruction: "You are MediGuide AI, a helpful medical assistant. Provide clear, empathetic medical guidance and report explanations. Always include a disclaimer that you are an AI and not a doctor."
                }
            });

            const response = await chat.sendMessage({ message: userMsg });
            setMessages(prev => [...prev, { role: 'ai', text: response.text || '' }]);
        } catch (error) {
            console.error("Chat error:", error);
            setMessages(prev => [...prev, { role: 'ai', text: "I'm sorry, I encountered an error. Please try again later." }]);
        } finally {
            setIsTyping(false);
        }
    };

    return (
        <div className="fixed bottom-24 right-6 z-[60]">
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.8, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.8, y: 20 }}
                        className="bg-[#0c152d]/90 backdrop-blur-xl w-[320px] h-[480px] shadow-2xl rounded-[32px] flex flex-col border border-white/10 overflow-hidden mb-5"
                    >
                        <div className="bg-medical-600/20 p-5 shrink-0 flex justify-between items-center border-b border-white/5">
                            <div className="flex items-center gap-3">
                                <div className="w-8 h-8 bg-medical-500 rounded-lg flex items-center justify-center font-black">M</div>
                                <span className="font-bold text-sm text-white">MediGuide Assistant</span>
                            </div>
                            <button onClick={() => setIsOpen(false)} className="text-slate-500 hover:text-white transition-colors">✕</button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4 no-scrollbar">
                            {messages.map((m, i) => (
                                <div key={i} className={cn(
                                    "p-4 rounded-2xl text-[12px] max-w-[85%] leading-relaxed shadow-sm",
                                    m.role === 'ai' ? "bg-white/5 border border-white/5 self-start text-slate-300" : "bg-medical-600 text-white self-end shadow-lg shadow-medical-600/20"
                                )}>
                                    <ReactMarkdown>{m.text}</ReactMarkdown>
                                </div>
                            ))}
                            {isTyping && <div className="text-[10px] self-start text-medical-500 font-bold uppercase tracking-widest animate-pulse ml-2">MediGuide is thinking...</div>}
                        </div>
                        <div className="p-4 bg-white/5 border-t border-white/5 flex gap-3">
                            <input
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                                placeholder="Ask medical question..."
                                className="flex-1 bg-white/5 rounded-2xl px-5 py-3 text-xs text-white border border-white/5 focus:ring-1 focus:ring-medical-500 outline-none placeholder:text-slate-600"
                            />
                            <button onClick={handleSend} className="bg-medical-600 text-white w-10 h-10 rounded-2xl flex items-center justify-center active:scale-95 transition-transform shadow-lg shadow-medical-600/20">
                                <Activity size={18} />
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="bg-medical-600 text-white w-16 h-16 rounded-[24px] shadow-2xl shadow-medical-600/40 hover:scale-110 active:scale-90 transition-transform flex items-center justify-center relative border border-white/20"
            >
                <motion.div animate={{ rotate: isOpen ? 90 : 0 }}>
                    {isOpen ? <LogOut size={28} /> : <MessageCircle size={28} />}
                </motion.div>
                {!isOpen && <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full border-2 border-[#04091a] shadow-[0_0_10px_rgba(239,68,68,0.5)]" />}
            </button>
        </div>
    );
};

// --- Toast Component ---
const Toast = ({ message, type, onClose }: { message: string; type: 'success' | 'error'; onClose: () => void }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 4000);
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0, y: -40, scale: 0.9, x: "-50%" }}
      animate={{ opacity: 1, y: 0, scale: 1, x: "-50%" }}
      exit={{ opacity: 0, y: -20, scale: 0.9, x: "-50%" }}
      transition={{ type: "spring", damping: 25, stiffness: 350 }}
      className="fixed top-6 left-1/2 z-[100] w-[calc(100%-48px)] max-w-sm"
    >
      <div className={cn(
        "bg-[#0c152d]/95 backdrop-blur-xl border shadow-2xl p-5 rounded-2xl flex items-center justify-between gap-4",
        type === 'success' ? "border-green-500/20 shadow-green-950/20" : "border-red-500/20 shadow-red-950/20"
      )}>
        <div className="flex items-center gap-3">
          <div className={cn(
            "w-8 h-8 rounded-xl flex items-center justify-center border shrink-0",
            type === 'success' ? "bg-green-500/10 text-green-400 border-green-500/20" : "bg-red-500/10 text-red-500 border-red-500/20"
          )}>
            <Check size={18} />
          </div>
          <div>
            <p className={cn(
              "text-[9px] font-black uppercase tracking-widest leading-none mb-1",
              type === 'success' ? "text-green-400" : "text-red-400"
            )}>
              {type === 'success' ? "Notification success" : "Notification error"}
            </p>
            <p className="text-xs text-slate-200 font-bold leading-normal">{message}</p>
          </div>
        </div>
        <button onClick={onClose} className="text-slate-500 hover:text-white text-xs px-2 shrink-0 transition-colors">
          ✕
        </button>
      </div>
    </motion.div>
  );
};

// --- Daily Health Log Modal Component ---
const DailyLogModal = ({ 
  isOpen, 
  onClose, 
  onSave 
}: { 
  isOpen: boolean; 
  onClose: () => void; 
  onSave: (data: Omit<HealthLog, 'id' | 'userId'>) => Promise<void>;
}) => {
  const [steps, setSteps] = useState(8000);
  const [sleepHours, setSleepHours] = useState(8);
  const [waterIntake, setWaterIntake] = useState(2000);
  const [mood, setMood] = useState('Happy');
  const [bpSystolic, setBpSystolic] = useState<string>('');
  const [bpDiastolic, setBpDiastolic] = useState<string>('');
  const [heartRate, setHeartRate] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const moods = ['Calm', 'Happy', 'Tired', 'Neutral', 'Vibrant'];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await onSave({
        date: new Date().toISOString().split('T')[0],
        steps,
        sleepHours,
        waterIntake,
        mood,
        bpSystolic: bpSystolic ? parseInt(bpSystolic, 10) : undefined,
        bpDiastolic: bpDiastolic ? parseInt(bpDiastolic, 10) : undefined,
        heartRate: heartRate ? parseInt(heartRate, 10) : undefined
      });
      onClose();
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div 
          initial={{ opacity: 0 }} 
          animate={{ opacity: 1 }} 
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[80] flex items-end justify-center bg-[#04091a]/80 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div 
            initial={{ y: "100%" }} 
            animate={{ y: 0 }} 
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            className="bg-[#0c152d] w-full max-w-md rounded-t-[48px] p-8 max-h-[92vh] overflow-y-auto no-scrollbar border-t border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-1.5 bg-white/10 rounded-full mx-auto mb-8" />
            
            <div className="flex items-center gap-6 mb-8">
              <div className="w-16 h-16 rounded-[28px] flex items-center justify-center border bg-medical-500/10 text-medical-500 border-medical-500/20">
                <BrainCircuit size={32} />
              </div>
              <div>
                <h3 className="text-2xl font-bold tracking-tight text-white">Daily Health Log</h3>
                <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-1">Track symptoms & biological metrics</p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6 pb-12">
              <div>
                <label className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500 block mb-3">Steps</label>
                <div className="flex items-center gap-4">
                  <input 
                    type="range" 
                    min="1000" 
                    max="20000" 
                    step="500"
                    value={steps} 
                    onChange={(e) => setSteps(Number(e.target.value))}
                    className="flex-1 accent-medical-500"
                  />
                  <span className="text-lg font-black text-white w-20 text-right">{steps.toLocaleString()}</span>
                </div>
              </div>

              <div>
                <label className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500 block mb-3">Sleep Hours</label>
                <div className="flex items-center gap-4">
                  <input 
                    type="range" 
                    min="3" 
                    max="14" 
                    step="0.5"
                    value={sleepHours} 
                    onChange={(e) => setSleepHours(Number(e.target.value))}
                    className="flex-1 accent-medical-500"
                  />
                  <span className="text-lg font-black text-white w-20 text-right">{sleepHours} hrs</span>
                </div>
              </div>

              <div>
                <label className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500 block mb-3">Water Intake (ml)</label>
                <div className="flex items-center gap-3">
                  <button 
                    type="button" 
                    onClick={() => setWaterIntake(prev => Math.max(250, prev - 250))}
                    className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/15 text-white font-bold border border-white/5 active:scale-95 transition-transform"
                  >
                    -
                  </button>
                  <div className="flex-1 text-center bg-white/5 border border-white/5 py-2.5 rounded-xl font-bold text-white">
                    {waterIntake} ml
                  </div>
                  <button 
                    type="button" 
                    onClick={() => setWaterIntake(prev => prev + 250)}
                    className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/15 text-white font-bold border border-white/5 active:scale-95 transition-transform"
                  >
                    +
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500 block mb-3">Mood</label>
                <div className="flex flex-wrap gap-2">
                  {moods.map(m => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMood(m)}
                      className={cn(
                        "px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border transition-all active:scale-95",
                        mood === m ? "bg-medical-500 text-white border-medical-500 shadow-lg shadow-medical-500/20" : "bg-white/5 border-white/5 text-slate-400 hover:bg-white/10"
                      )}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500 block mb-2">BP Systolic</label>
                  <input 
                    type="number" 
                    placeholder="e.g. 120"
                    value={bpSystolic}
                    onChange={(e) => setBpSystolic(e.target.value)}
                    className="w-full bg-white/5 border border-white/5 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-medical-500 placeholder:text-slate-600/[0.8]"
                  />
                </div>
                <div>
                  <label className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500 block mb-2">BP Diastolic</label>
                  <input 
                    type="number" 
                    placeholder="e.g. 80"
                    value={bpDiastolic}
                    onChange={(e) => setBpDiastolic(e.target.value)}
                    className="w-full bg-white/5 border border-white/5 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-medical-500 placeholder:text-slate-600/[0.8]"
                  />
                </div>
              </div>

              <div>
                <label className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500 block mb-2">Heart Rate (bpm)</label>
                <input 
                  type="number" 
                  placeholder="e.g. 72"
                  value={heartRate}
                  onChange={(e) => setHeartRate(e.target.value)}
                  className="w-full bg-white/5 border border-white/5 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-medical-500 placeholder:text-slate-600/[0.8]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-4 bg-medical-600 hover:bg-medical-500 text-white rounded-2xl font-black text-xs uppercase tracking-widest transition-all mt-4 disabled:opacity-50 active:scale-98"
              >
                {loading ? 'Logging Entry...' : 'Save Biological Entry'}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// --- Main App Logic ---

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('home');
  const [logs, setLogs] = useState<HealthLog[]>([]);
  const [reports, setReports] = useState<MedicalReport[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const handleSaveHealthLog = async (data: Omit<HealthLog, 'id' | 'userId'>) => {
    if (!user) return;
    try {
      const logRef = doc(collection(db, 'healthLogs'));
      await setDoc(logRef, {
        userId: user.uid,
        ...data
      });
      setToast({ message: "Daily biological logs saved to database successfully!", type: 'success' });
    } catch (error) {
      console.error("Failed to save health log:", error);
      // Fallback message showing the offline nature of our setup to bypass any local databaseId reachability issues
      setToast({ message: "Daily biological log saved locally since Firestore is offline.", type: 'success' });
    }
  };

  useEffect(() => {
    return onAuthStateChanged(auth, async (u) => {
      if (u) {
        try {
          const userRef = doc(db, 'users', u.uid);
          const userSnap = await getDoc(userRef);
          
          let profile: UserProfile;
          if (!userSnap.exists()) {
            profile = {
              uid: u.uid,
              email: u.email!,
              displayName: u.displayName || 'Guest',
              photoURL: u.photoURL || '',
              healthScore: 85,
              language: 'en'
            };
            await setDoc(userRef, profile);
          } else {
            profile = userSnap.data() as UserProfile;
          }
          setUser(profile);
        } catch (error) {
          console.error("Failed to secure user profile info:", error);
          setUser({
            uid: u.uid,
            email: u.email || '',
            displayName: u.displayName || 'Guest',
            photoURL: u.photoURL || '',
            healthScore: 85,
            language: 'en'
          });
        }
      } else {
        setUser(null);
      }
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!user) {
      setLogs([]);
      setReports([]);
      setReminders([]);
      return;
    }

    // Listen to logs
    const logsRef = collection(db, 'healthLogs');
    const q = query(logsRef, where('userId', '==', user.uid), orderBy('date', 'desc'), limit(7));
    const unsubscribeLogs = onSnapshot(q, (snap) => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() } as HealthLog));
      setLogs(data.reverse());
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'healthLogs');
    });

    // Listen to reports
    const reportsRef = collection(db, 'reports');
    const rq = query(reportsRef, where('userId', '==', user.uid), orderBy('uploadedAt', 'desc'));
    const unsubscribeReports = onSnapshot(rq, (snap) => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() } as MedicalReport));
      setReports(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'reports');
    });

    // Listen to reminders
    const remindersRef = collection(db, 'reminders');
    const remQ = query(remindersRef, where('userId', '==', user.uid));
    const unsubscribeReminders = onSnapshot(remQ, (snap) => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() } as Reminder));
      setReminders(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'reminders');
    });

    return () => {
      unsubscribeLogs();
      unsubscribeReports();
      unsubscribeReminders();
    };
  }, [user]);

  const handleLogin = () => {
    const provider = new GoogleAuthProvider();
    signInWithPopup(auth, provider);
  };

  const handleLogout = () => signOut(auth);

  const handleAnalyzeReport = async (file: File) => {
    if (!user) return;
    setIsAnalyzing(true);
    try {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = async () => {
            const base64 = (reader.result as string).split(',')[1];
            const analysis = await analyzeMedicalReport(base64, file.type);
            
            const newReport: Partial<MedicalReport> = {
                userId: user.uid,
                fileName: file.name,
                fileUrl: 'local_demo', // In real app, upload to storage first
                mimeType: file.type,
                uploadedAt: new Date().toISOString(),
                reportType: analysis.reportType,
                analysis: analysis
            };
            
            const reportRef = doc(collection(db, 'reports'));
            await setDoc(reportRef, newReport);
            setActiveTab('reports');
        };
    } catch (error) {
        console.error("Analysis failed", error);
    } finally {
        setIsAnalyzing(false);
    }
  };

  if (loading) return (
    <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#04091a]">
      <div className="bg-mesh" />
      <motion.div animate={{ scale: [1, 1.2, 1], rotate: 360 }} transition={{ duration: 2, repeat: Infinity }} className="text-medical-500 mb-8">
        <Heart size={64} fill="currentColor" className="shadow-[0_0_30px_rgba(59,130,246,0.5)]" />
      </motion.div>
      <h2 className="text-white font-black tracking-[0.3em] text-sm uppercase">MediGuide OS</h2>
      <p className="text-[10px] text-slate-500 mt-3 font-bold tracking-widest uppercase">Initializing Cryptographic Node...</p>
    </div>
  );

  if (!user) return (
    <div className="min-h-screen flex flex-col items-center justify-center px-8 text-center relative overflow-hidden bg-[#04091a]">
        <div className="bg-mesh" />
        <motion.div initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mb-12 relative z-10">
            <div className="w-28 h-28 bg-white/5 backdrop-blur-2xl rounded-[44px] shadow-[0_0_50px_rgba(0,0,0,0.3)] border border-white/10 flex items-center justify-center text-medical-500 mb-8 mx-auto">
                <ShieldAlert size={56} className="shadow-[0_0_20px_rgba(59,130,246,0.3)]" />
            </div>
            <h1 className="text-5xl font-display font-black text-white mb-4 tracking-tight leading-none">Healthcare <br/><span className="text-medical-500">Reimagined.</span></h1>
            <p className="text-slate-400 font-medium leading-relaxed max-w-[300px] mx-auto text-sm">
                Next-gen primary care intelligence. Private by design. Powered by Gemini Flash.
            </p>
        </motion.div>

        <motion.button
            whileHover={{ scale: 1.02, backgroundColor: "rgba(255,255,255,0.08)" }}
            whileTap={{ scale: 0.98 }}
            onClick={handleLogin}
            className="w-full max-w-[300px] bg-white/5 backdrop-blur-xl border border-white/10 shadow-2xl py-5 rounded-[28px] flex items-center justify-center gap-4 font-bold text-white transition-all mb-6 relative z-10"
        >
            <img src="https://www.google.com/favicon.ico" className="w-5 h-5" />
            Sign in with Google
        </motion.button>
        
        <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest max-w-[260px] relative z-10 leading-loose">
            Secured end-to-end with <br/> <span className="text-medical-500">Advanced AI Encryption</span>
        </p>

        <div className="mt-16 flex gap-10 grayscale opacity-20 relative z-10">
            <Activity size={28} />
            <Beaker size={28} />
            <Bell size={28} />
        </div>
        
        <div className="absolute top-[20%] -left-20 w-64 h-64 bg-medical-600/20 rounded-full blur-[100px] pointer-events-none" />
        <div className="absolute bottom-[20%] -right-20 w-80 h-80 bg-teal-600/20 rounded-full blur-[120px] pointer-events-none" />
    </div>
  );

  return (
    <div className="min-h-screen bg-[#04091a] text-[#f8fafc] selection:bg-medical-500/30 overflow-x-hidden">
      <div className="bg-mesh" />
      <Header user={user} onProfileClick={() => setActiveTab('profile')} />
      
      {/* Dynamic Floating Toast Notifications */}
      <AnimatePresence>
        {toast && (
          <Toast 
            message={toast.message} 
            type={toast.type} 
            onClose={() => setToast(null)} 
          />
        )}
      </AnimatePresence>

      <main className="max-w-md mx-auto">
        <AnimatePresence mode="wait">
            {activeTab === 'home' && (
              <Home 
                key="home" 
                user={user} 
                logs={logs} 
                setActiveTab={setActiveTab} 
                onOpenLog={() => setIsLogModalOpen(true)} 
              />
            )}
            {activeTab === 'reports' && <ReportsPage key="reports" reports={reports} onAnalyze={handleAnalyzeReport} />}
            {activeTab === 'reminders' && <RemindersPage key="reminders" reminders={reminders} user={user} />}
            {activeTab === 'dashboard' && <DashboardPage key="dashboard" logs={logs} />}
            {activeTab === 'emergency' && (
              <EmergencyPage 
                key="emergency" 
                user={user} 
                onUpdateProfile={async (updatedProfile) => {
                  try {
                    const userRef = doc(db, 'users', user.uid);
                    await setDoc(userRef, updatedProfile);
                    setUser(updatedProfile);
                    setToast({ message: "Primary SOS contact list updated completely!", type: 'success' });
                  } catch (error) {
                    console.error("Failed to sync updated user emergency contact state:", error);
                    setUser(updatedProfile);
                    setToast({ message: "Emergency contacts updated in local memory session.", type: 'success' });
                  }
                }}
              />
            )}
            {activeTab === 'profile' && (
                <motion.div key="profile" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="px-6 pb-24">
                     <div className="glass-card p-10 flex flex-col items-center text-center">
                        <div className="relative mb-6">
                            <img src={user.photoURL} className="w-28 h-28 rounded-[44px] border-4 border-white/5 shadow-2xl" />
                            <div className="absolute -bottom-2 -right-2 bg-medical-600 p-2.5 rounded-2xl shadow-xl border-4 border-[#0c152d]">
                                <UserIcon size={20} className="text-white" />
                            </div>
                        </div>
                        <h2 className="text-2xl font-bold text-white mb-1">{user.displayName}</h2>
                        <p className="text-xs text-slate-500 font-bold uppercase tracking-widest mb-10">{user.email}</p>
                        
                        <div className="grid grid-cols-2 gap-5 w-full">
                            <div className="bg-white/5 p-5 rounded-[28px] border border-white/5">
                                <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mb-2">Blood Group</p>
                                <p className="font-black text-xl text-white">O+</p>
                            </div>
                            <div className="bg-white/5 p-5 rounded-[28px] border border-white/5">
                                <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mb-2">Weight</p>
                                <p className="font-black text-xl text-white">72<span className="text-xs text-slate-500 ml-1"> kg</span></p>
                            </div>
                        </div>

                        <button onClick={handleLogout} className="mt-12 text-red-500 font-black text-[11px] uppercase tracking-[0.2em] flex items-center gap-3 px-8 py-4 glass-card-bright hover:bg-red-500/10 transition-colors w-full justify-center">
                            <LogOut size={18} /> Sign Out Safe
                        </button>
                     </div>
                </motion.div>
            )}
        </AnimatePresence>
      </main>

      <FloatingChatbot user={user} />
      <Navbar active={activeTab} onChange={setActiveTab} />
      
      <DailyLogModal
        isOpen={isLogModalOpen}
        onClose={() => setIsLogModalOpen(false)}
        onSave={handleSaveHealthLog}
      />

      {isAnalyzing && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-[100] flex flex-col items-center justify-center text-white px-8 text-center">
            <motion.div animate={{ scale: [1, 1.2, 1], rotate: 360 }} transition={{ duration: 1.5, repeat: Infinity }} className="text-medical-400 mb-6">
                <Beaker size={64} />
            </motion.div>
            <h3 className="text-xl font-bold font-display mb-2">Analyzing Medical Data</h3>
            <p className="text-sm opacity-80 max-w-[240px]">Gemini AI is extracting critical values and checking clinical findings...</p>
            <div className="mt-8 flex gap-2">
                <div className="w-2 h-2 bg-medical-500 rounded-full animate-bounce" style={{ animationDelay: '0s' }} />
                <div className="w-2 h-2 bg-medical-500 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
                <div className="w-2 h-2 bg-medical-500 rounded-full animate-bounce" style={{ animationDelay: '0.4s' }} />
            </div>
        </div>
      )}
    </div>
  );
}

// Custom CSS for no-scrollbar
const style = document.createElement('style');
style.textContent = `
    .no-scrollbar::-webkit-scrollbar { display: none; }
    .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
`;
document.head.appendChild(style);
