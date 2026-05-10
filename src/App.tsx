/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Ticket, Search, Calendar, MapPin, Music, Trophy, Gamepad2,
  CheckCircle2, ArrowLeft, Loader2, AlertCircle, LayoutDashboard,
  ShieldCheck, TrendingUp, CreditCard, Users, RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const SUPABASE_URL = 'https://sejuoqgvzbtnesylrlfw.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNlanVvcWd2emJ0bmVzeWxybGZ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzgyOTY5MzcsImV4cCI6MjA5Mzg3MjkzN30.tX81B8ZHKj-pFbqrAjM94d7_Mp-pUn0NajS-6fqhmLI';
const EDGE_FUNCTION_URL = 'https://sejuoqgvzbtnesylrlfw.supabase.co/functions/v1/ecpay-checkout';

const HEADERS = {
  'apikey': SUPABASE_ANON_KEY,
  'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
  'Content-Type': 'application/json',
  'Prefer': 'return=representation'
};

type EventType = 'concert' | 'sport' | 'esport';

interface DBEvent {
  id: number;
  title: string;
  venue: string;
  event_date: string;
  type: EventType;
  price: number;
  tickets_available: number;
  tickets_total: number;
  image_url?: string;
}

interface SeatPrice {
  id: number;
  event_id: number;
  zone: string;
  zone_name: string;
  price: number;
}

interface Order {
  id: number | string;
  buyer_email: string;
  buyer_name: string;
  event_id: number;
  seat_zone: string;
  quantity: number;
  total_price: number;
  created_at: string;
  status: string;
  events: DBEvent;
}

export default function App() {
  const [view, setView] = useState<'events'|'purchase'|'success'|'query'|'admin'|'adminLogin'>('events');
  const [adminSubView, setAdminSubView] = useState<'tickets'|'orders'>('tickets');
  const [dbEvents, setDbEvents] = useState<DBEvent[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<DBEvent|null>(null);
  const [seatPrices, setSeatPrices] = useState<SeatPrice[]>([]);
  const [selectedZone, setSelectedZone] = useState<string>('');
  const [selectedZonePrice, setSelectedZonePrice] = useState<number>(0);
  const [quantity, setQuantity] = useState<number>(1);
  const [queryEmail, setQueryEmail] = useState('');
  const [queryResults, setQueryResults] = useState<Order[]>([]);
  const [adminOrders, setAdminOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [error, setError] = useState<string|null>(null);
  const [emailError, setEmailError] = useState('');
  const [purchaseError, setPurchaseError] = useState('');
  const [lastOrder, setLastOrder] = useState<any>(null);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [ticketInputs, setTicketInputs] = useState<Record<number,string>>({});
  const [updateMsg, setUpdateMsg] = useState<Record<number,string>>({});

  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const idRef = useRef<HTMLInputElement>(null);

  // 偵測付款成功回調
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('payment') === 'success') {
      setView('success');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  useEffect(() => { loadEvents(); }, []);

  const loadEvents = async () => {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/events?select=*&order=event_date`, { headers: HEADERS });
      const data = await res.json();
      setDbEvents(data);
      const inputs: Record<number,string> = {};
      data.forEach((e: DBEvent) => { inputs[e.id] = String(e.tickets_available); });
      setTicketInputs(inputs);
    } catch(e) { console.error('載入活動失敗', e); }
  };

  const loadSeatPrices = async (eventId: number) => {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/seat_prices?event_id=eq.${eventId}&select=*&order=price.desc`, { headers: HEADERS });
      const data = await res.json();
      setSeatPrices(data);
      if (data.length > 0) {
        setSelectedZone(data[0].zone);
        setSelectedZonePrice(data[0].price);
      }
    } catch(e) { console.error('載入座位票價失敗', e); }
  };

  const loadAdminData = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/orders?select=*,events(title,type,event_date,venue)&order=created_at.desc`, { headers: HEADERS });
      const data = await res.json();
      setAdminOrders(data || []);
      await loadEvents();
    } catch(e) { console.error('載入後台失敗', e); }
    finally { setIsLoading(false); }
  };

  const getTypeEmoji = (type: EventType) => type === 'concert' ? '🎤' : type === 'sport' ? '⚽' : '🎮';
  const getTypeIcon = (type: EventType) => {
    switch(type) {
      case 'concert': return <Music className="w-4 h-4" />;
      case 'sport': return <Trophy className="w-4 h-4" />;
      case 'esport': return <Gamepad2 className="w-4 h-4" />;
    }
  };

  const validateEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const formatTWTime = (d: string) => new Date(d).toLocaleString('zh-TW', {
    timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false
  });

  const getTodayTWOrders = (orders: Order[]) => {
    const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Taipei' });
    return orders.filter(o => new Date(o.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Taipei' }) === todayStr).length;
  };

  const getSportImage = (title: string) => {
    const t = title.toLowerCase();
    if (t.includes('棒球') || t.includes('baseball') || t.includes('職棒'))
      return 'https://images.unsplash.com/photo-1516731415730-0c607149933a?auto=format&fit=crop&q=80&w=800';
    return 'https://images.unsplash.com/photo-1461896704075-97d573967e91?auto=format&fit=crop&q=80&w=800';
  };

  const handleSelectEvent = (event: DBEvent) => {
    setSelectedEvent(event);
    setPurchaseError('');
    setQuantity(1);
    loadSeatPrices(event.id);
    setView('purchase');
  };

  const handleZoneChange = (zone: string) => {
    setSelectedZone(zone);
    const sp = seatPrices.find(s => s.zone === zone);
    if (sp) setSelectedZonePrice(sp.price);
  };

  // ── 購票：呼叫 Edge Function → 跳轉綠界 ──────────────────
  const handlePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvent) return;
    const name  = nameRef.current?.value.trim() || '';
    const email = emailRef.current?.value.trim() || '';
    const phone = phoneRef.current?.value.trim() || '';
    const idNum = idRef.current?.value.trim().toUpperCase() || '';

    if (name.length < 2)                  { setPurchaseError('請輸入有效姓名（至少 2 字）'); return; }
    if (!validateEmail(email))             { setPurchaseError('請輸入有效的 Email'); return; }
    if (!/^09\d{8}$/.test(phone))         { setPurchaseError('請輸入有效手機號碼（09xxxxxxxx）'); return; }
    if (!/^[A-Z][12]\d{8}$/.test(idNum)) { setPurchaseError('請輸入有效身分證字號'); return; }
    if (!selectedZone)                     { setPurchaseError('請選擇座位區域'); return; }

    setPurchaseError(''); setIsPurchasing(true);
    try {
      const res = await fetch(EDGE_FUNCTION_URL, {
        method: 'POST',
        headers: { 'apikey': SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event_id: selectedEvent.id,
          buyer_name: name,
          buyer_email: email,
          buyer_phone: phone,
          buyer_id_number: idNum,
          seat_zone: selectedZone,
          quantity,
          unit_price: selectedZonePrice
        })
      });
      const data = await res.json();
      if (!res.ok || data.error) { setPurchaseError(data.error || '付款初始化失敗，請稍後再試'); return; }
      const win = window.open('', '_self');
      if (win) { win.document.open(); win.document.write(data.formHtml); win.document.close(); }
    } catch { setPurchaseError('連線失敗，請確認網路後再試'); }
    finally { setIsPurchasing(false); }
  };

  const handleQueryOrders = async () => {
    if (!validateEmail(queryEmail)) { setEmailError('請輸入有效的 Email 格式'); return; }
    setEmailError(''); setIsLoading(true); setError(null); setQueryResults([]);
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/orders?buyer_email=eq.${encodeURIComponent(queryEmail)}&select=*,events(id,title,event_date,venue,type)&order=created_at.desc`, { headers: HEADERS });
      if (!res.ok) throw new Error('查詢失敗');
      const data = await res.json();
      setQueryResults(data);
      if (data.length === 0) setError('查無訂單，請確認 Email 是否正確');
    } catch(err: any) { setError(err.message || '查詢時發生錯誤'); }
    finally { setIsLoading(false); }
  };

  const handleAdminAuth = (e: React.FormEvent) => {
    e.preventDefault();
    if (adminPassword === 'admin1234') {
      setIsAdminAuthenticated(true); setLoginError(''); setAdminPassword('');
      setView('admin'); loadAdminData();
    } else { setLoginError('密碼錯誤，請重新輸入'); }
  };

  const updateTickets = async (eventId: number) => {
    const val = parseInt(ticketInputs[eventId] || '0');
    if (isNaN(val) || val < 0) { setUpdateMsg(p => ({...p, [eventId]: '❌ 請輸入有效數字'})); return; }
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/events?id=eq.${eventId}`, {
        method: 'PATCH', headers: HEADERS, body: JSON.stringify({ tickets_available: val })
      });
      await loadEvents();
      setUpdateMsg(p => ({...p, [eventId]: '✅ 更新成功'}));
      setTimeout(() => setUpdateMsg(p => ({...p, [eventId]: ''})), 2000);
    } catch { setUpdateMsg(p => ({...p, [eventId]: '❌ 更新失敗'})); }
  };

  const resetHome = () => { setView('events'); setSelectedEvent(null); setQueryResults([]); setQueryEmail(''); setError(null); setPurchaseError(''); setSeatPrices([]); };
  const totalRevenue = adminOrders.reduce((acc, o) => acc + (o.total_price || 0), 0);
  const totalAmount = selectedZonePrice * quantity;

  return (
    <div className="min-h-screen bg-[#050505] text-[#e0e0e0] font-sans selection:bg-purple-500/30 overflow-x-hidden relative">
      <div className="ambient-glow-purple" /><div className="ambient-glow-blue" />

      <nav className="sticky top-0 z-50 bg-black/40 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 cursor-pointer group" onClick={resetHome}>
            <div className="w-8 h-8 bg-gradient-to-br from-purple-600 to-blue-600 rounded-lg flex items-center justify-center shadow-lg shadow-purple-500/20 group-hover:scale-110 transition-transform">
              <Ticket className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-bold tracking-tight uppercase">Ticket<span className="text-purple-400">Pro</span></span>
          </div>
          <div className="flex items-center gap-6">
            <button onClick={() => setView('query')} className={`text-sm font-medium transition-colors ${view==='query'?'text-white':'text-white/60 hover:text-white'}`}>訂單查詢</button>
            <button onClick={() => isAdminAuthenticated ? (setView('admin'), loadAdminData()) : setView('adminLogin')}
              className={`text-sm font-medium transition-colors flex items-center gap-1.5 ${view==='admin'||view==='adminLogin'?'text-purple-400':'text-white/60 hover:text-white'}`}>
              <ShieldCheck className="w-4 h-4" />管理後台
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-6xl mx-auto px-6 py-12 relative z-10">
        <AnimatePresence mode="wait">

          {/* 活動列表 */}
          {view === 'events' && (
            <motion.div key="events" initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-10}}>
              <div className="mb-12">
                <h1 className="text-4xl font-extrabold mb-3 tracking-tight">探索熱門活動</h1>
                <p className="text-white/50">發現頂尖音樂會與體育盛事，即刻預訂您的席位</p>
              </div>
              {dbEvents.length === 0 ? (
                <div className="text-center py-24 text-white/30"><Loader2 className="w-8 h-8 animate-spin mx-auto mb-4"/>載入活動中...</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {dbEvents.map((event) => {
                    const sold = event.tickets_available <= 0;
                    const low  = event.tickets_available > 0 && event.tickets_available <= 10;
                    const displayImage = (event.image_url && event.image_url.trim() !== '')
                      ? event.image_url
                      : event.type === 'sport' ? getSportImage(event.title)
                      : event.type === 'esport' ? 'https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&q=80&w=800'
                      : 'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&q=80&w=800';
                    return (
                      <motion.div key={event.id} whileHover={{y:-8}}
                        className={`group bg-[#121214] border rounded-3xl overflow-hidden transition-all flex flex-col shadow-2xl ${sold?'border-white/5 opacity-60':'border-white/10 hover:border-purple-500/30'}`}>
                        <div className="h-48 relative overflow-hidden">
                          <img src={displayImage} alt={event.title} referrerPolicy="no-referrer" className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"/>
                          <div className="absolute inset-0 bg-gradient-to-t from-[#121214] via-transparent to-transparent opacity-80"/>
                          <div className="absolute top-4 left-4 bg-black/60 backdrop-blur-xl px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-[0.2em] flex items-center gap-2 ring-1 ring-white/20">
                            {getTypeIcon(event.type)}{event.type}
                          </div>
                          {sold && <div className="absolute top-4 right-4 bg-red-600 text-white text-[10px] font-black px-3 py-1.5 rounded-lg uppercase tracking-widest">SOLD OUT</div>}
                        </div>
                        <div className="p-6 flex-1 flex flex-col">
                          <h3 className="text-xl font-extrabold mb-3 leading-tight tracking-tight group-hover:text-purple-400 transition-colors uppercase">{event.title}</h3>
                          <div className="space-y-2 mb-4 text-sm text-white/50">
                            <div className="flex items-center gap-2"><Calendar className="w-4 h-4 text-purple-400/70"/>{formatTWTime(event.event_date)}</div>
                            <div className="flex items-center gap-2"><MapPin className="w-4 h-4 text-purple-400/70"/>{event.venue}</div>
                          </div>
                          <div className="mt-auto flex items-center justify-between pt-4 border-t border-white/5">
                            <div>
                              <div className="text-[10px] text-white/30 uppercase font-bold tracking-widest mb-1">票價起</div>
                              <div className="text-2xl font-bold font-mono">NT$ {event.price.toLocaleString()}</div>
                              <div className={`text-xs mt-1 ${sold?'text-red-400':low?'text-orange-400 animate-pulse':'text-white/40'}`}>
                                {sold?'已售完':low?`⚠️ 剩 ${event.tickets_available} 張`:`剩餘 ${event.tickets_available} 張`}
                              </div>
                            </div>
                            <button disabled={sold} onClick={() => handleSelectEvent(event)}
                              className="bg-gradient-to-r from-purple-600 to-blue-600 disabled:from-white/10 disabled:to-white/10 disabled:cursor-not-allowed text-white font-bold py-3 px-5 rounded-xl transition-all active:scale-95 text-sm">
                              {sold?'已售完':'立即購票'}
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}

          {/* 購票表單 */}
          {view === 'purchase' && selectedEvent && (
            <motion.div key="purchase" initial={{opacity:0,x:20}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-20}} className="max-w-2xl mx-auto">
              <button onClick={() => setView('events')} className="flex items-center text-white/40 hover:text-white mb-8 transition-colors gap-2 group text-sm font-bold uppercase tracking-widest">
                <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform"/>返回
              </button>
              <div className="bg-white/[0.03] border border-white/10 rounded-[2.5rem] p-8 shadow-2xl backdrop-blur-xl">
                <div className="mb-8 pb-8 border-b border-white/10">
                  <div className="text-purple-400 font-black uppercase text-[10px] tracking-[0.3em] mb-2">{selectedEvent.type}</div>
                  <h2 className="text-2xl font-extrabold mb-2">{selectedEvent.title}</h2>
                  <div className="flex gap-4 text-sm text-white/50 flex-wrap">
                    <span className="flex items-center gap-1"><MapPin className="w-4 h-4"/>{selectedEvent.venue}</span>
                    <span className="flex items-center gap-1"><Calendar className="w-4 h-4"/>{formatTWTime(selectedEvent.event_date)}</span>
                  </div>
                </div>

                <form className="space-y-5" onSubmit={handlePurchase}>
                  {/* 座位區域選擇（帶票價）*/}
                  <div>
                    <label className="block text-[10px] text-purple-400 uppercase tracking-widest font-bold mb-3">選擇座位區域</label>
                    {seatPrices.length === 0 ? (
                      <div className="text-white/30 text-sm flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin"/>載入座位資訊...</div>
                    ) : (
                      <div className="grid grid-cols-2 gap-3">
                        {seatPrices.map((sp) => (
                          <button key={sp.zone} type="button"
                            onClick={() => handleZoneChange(sp.zone)}
                            className={`p-4 rounded-2xl border text-left transition-all ${selectedZone===sp.zone?'border-purple-500 bg-purple-500/10':'border-white/10 bg-black/20 hover:border-white/20'}`}>
                            <div className={`text-xs font-black uppercase tracking-widest mb-1 ${selectedZone===sp.zone?'text-purple-400':'text-white/40'}`}>{sp.zone_name}</div>
                            <div className="text-lg font-bold font-mono">NT$ {sp.price.toLocaleString()}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 購票數量 */}
                  <div>
                    <label className="block text-[10px] text-purple-400 uppercase tracking-widest font-bold mb-3">購票數量</label>
                    <div className="flex items-center gap-4">
                      <button type="button" onClick={() => setQuantity(q => Math.max(1, q-1))}
                        className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors flex items-center justify-center text-xl font-bold">−</button>
                      <span className="text-2xl font-bold font-mono w-8 text-center">{quantity}</span>
                      <button type="button" onClick={() => setQuantity(q => Math.min(4, q+1))}
                        className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors flex items-center justify-center text-xl font-bold">+</button>
                      <span className="text-sm text-white/30">（最多 4 張）</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div><label className="block text-[10px] text-purple-400 uppercase tracking-widest font-bold mb-2">購票人姓名</label>
                      <input ref={nameRef} required type="text" placeholder="王小明" className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-purple-500 transition-colors text-sm placeholder:text-white/20"/></div>
                    <div><label className="block text-[10px] text-purple-400 uppercase tracking-widest font-bold mb-2">電子郵件</label>
                      <input ref={emailRef} required type="email" placeholder="example@email.com" className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-purple-500 transition-colors text-sm placeholder:text-white/20"/></div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div><label className="block text-[10px] text-purple-400 uppercase tracking-widest font-bold mb-2">手機號碼</label>
                      <input ref={phoneRef} required type="tel" placeholder="09xxxxxxxx" maxLength={10} className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-purple-500 transition-colors text-sm placeholder:text-white/20"/></div>
                    <div><label className="block text-[10px] text-purple-400 uppercase tracking-widest font-bold mb-2">身分證字號</label>
                      <input ref={idRef} required type="text" placeholder="A123456789" maxLength={10} className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-purple-500 transition-colors text-sm placeholder:text-white/20"/></div>
                  </div>

                  {purchaseError && (
                    <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-red-400 text-sm flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 flex-shrink-0"/>{purchaseError}
                    </div>
                  )}

                  <div className="bg-purple-500/5 border border-purple-500/20 rounded-xl px-4 py-3 text-xs text-purple-300/70 flex items-start gap-2">
                    <CreditCard className="w-4 h-4 flex-shrink-0 mt-0.5"/>
                    <span>點擊「前往付款」後將跳轉至綠界金流頁面完成付款（信用卡 / ATM / 超商）</span>
                  </div>

                  {/* 金額小計 */}
                  <div className="pt-4 border-t border-white/10">
                    <div className="bg-white/[0.03] rounded-2xl p-4 mb-4 space-y-2 text-sm">
                      <div className="flex justify-between text-white/50">
                        <span>{seatPrices.find(s=>s.zone===selectedZone)?.zone_name || '—'}</span>
                        <span>NT$ {selectedZonePrice.toLocaleString()} × {quantity}</span>
                      </div>
                      <div className="flex justify-between font-black text-lg pt-2 border-t border-white/10">
                        <span>應付總計</span>
                        <span className="text-purple-400 font-mono">NT$ {totalAmount.toLocaleString()}</span>
                      </div>
                    </div>
                    <button type="submit" disabled={isPurchasing || seatPrices.length === 0}
                      className="w-full bg-gradient-to-r from-purple-600 to-blue-600 disabled:from-white/20 disabled:to-white/20 disabled:cursor-not-allowed text-white font-black py-4 rounded-2xl transition-all active:scale-[0.98] uppercase tracking-widest text-sm flex items-center justify-center gap-3">
                      {isPurchasing ? <><Loader2 className="w-5 h-5 animate-spin"/>跳轉中...</> : '前往付款 →'}
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          )}

          {/* 購票成功 */}
          {view === 'success' && (
            <motion.div key="success" initial={{opacity:0,scale:0.95}} animate={{opacity:1,scale:1}} className="max-w-2xl mx-auto text-center py-20">
              <div className="mb-10 inline-flex items-center justify-center w-20 h-20 bg-green-500/10 border border-green-500/20 rounded-full">
                <CheckCircle2 className="w-10 h-10 text-green-400" strokeWidth={2}/>
              </div>
              <h1 className="text-4xl font-extrabold mb-4 tracking-tight">付款成功！</h1>
              <p className="text-white/50 mb-8 text-sm">您的票券已確認，請至「訂單查詢」查看詳情</p>
              <div className="flex items-center justify-center gap-4">
                <button onClick={resetHome} className="px-8 py-4 bg-white/5 hover:bg-white/10 border border-white/10 rounded-2xl font-bold text-sm uppercase tracking-widest transition-all">繼續購票</button>
                <button onClick={() => setView('query')} className="px-8 py-4 bg-gradient-to-r from-purple-600 to-blue-600 rounded-2xl font-bold text-sm uppercase tracking-widest transition-all">查詢我的訂單</button>
              </div>
            </motion.div>
          )}

          {/* 訂單查詢 */}
          {view === 'query' && (
            <motion.div key="query" initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} className="max-w-4xl mx-auto">
              <div className="w-full max-w-2xl mx-auto bg-white/5 border border-white/10 rounded-[2rem] p-8 mb-12 backdrop-blur-2xl">
                <h2 className="text-xl font-bold mb-6 flex items-center gap-3 uppercase tracking-widest"><Search className="w-5 h-5 text-purple-400"/>訂單查詢</h2>
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="flex-1">
                    <input type="email" value={queryEmail} onChange={(e) => setQueryEmail(e.target.value)} onKeyDown={(e) => e.key==='Enter' && handleQueryOrders()} placeholder="請輸入購票時的 Email"
                      className={`w-full bg-black/40 border ${emailError?'border-red-500':'border-white/10'} rounded-2xl px-6 py-4 focus:outline-none focus:border-purple-500 transition-colors text-sm placeholder:text-white/20`}/>
                    {emailError && <p className="text-red-400 text-xs mt-2 ml-1">{emailError}</p>}
                  </div>
                  <button onClick={handleQueryOrders} disabled={isLoading} className="bg-white text-black px-10 py-4 rounded-xl font-black text-sm hover:bg-purple-400 transition-colors disabled:bg-white/20 uppercase tracking-widest flex items-center justify-center gap-2">
                    {isLoading ? <Loader2 className="w-5 h-5 animate-spin"/> : '查詢'}
                  </button>
                </div>
              </div>
              <div className="space-y-6 pb-24">
                {queryResults.length > 0 ? (
                  <>
                    <div className="text-xs text-white/30 uppercase tracking-widest font-bold px-2 mb-4">找到 {queryResults.length} 筆訂單</div>
                    {queryResults.map((order) => (
                      <motion.div key={order.id} initial={{opacity:0,y:20}} animate={{opacity:1,y:0}}
                        className="bg-gradient-to-r from-white/[0.05] to-transparent border border-white/10 rounded-2xl p-6 flex flex-col md:flex-row md:items-center gap-6 hover:border-white/20 transition-all">
                        <div className="w-16 h-16 bg-purple-500/10 rounded-2xl flex items-center justify-center flex-shrink-0 border border-purple-500/20 text-2xl">{getTypeEmoji(order.events?.type)}</div>
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2 flex-wrap">
                            <h3 className="font-bold text-lg">{order.events?.title}</h3>
                            <span className={`text-[10px] font-black px-2 py-1 rounded border uppercase tracking-widest ${order.status==='confirmed'?'bg-green-500/10 text-green-400 border-green-500/20':'bg-yellow-500/10 text-yellow-400 border-yellow-500/20'}`}>
                              {order.status==='confirmed'?'已確認':'待付款'}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-4 text-xs text-white/50">
                            <span className="flex items-center gap-1"><Calendar className="w-3 h-3"/>{order.events ? formatTWTime(order.events.event_date) : '—'}</span>
                            <span className="flex items-center gap-1"><MapPin className="w-3 h-3"/>{order.events?.venue}</span>
                          </div>
                        </div>
                        <div className="text-right border-t md:border-t-0 md:border-l border-white/10 pt-4 md:pt-0 md:pl-8">
                          <div className="text-xs text-white/40 mb-1">{order.seat_zone} 區 × {order.quantity} 張</div>
                          <div className="text-xl font-bold font-mono">NT$ {order.total_price?.toLocaleString()}</div>
                          <div className="text-[10px] text-white/20 mt-1">{formatTWTime(order.created_at)}</div>
                        </div>
                      </motion.div>
                    ))}
                  </>
                ) : error ? (
                  <div className="flex flex-col items-center py-16 text-center"><AlertCircle className="w-10 h-10 text-white/20 mb-4"/><p className="text-white/40 font-bold uppercase tracking-widest text-sm">{error}</p></div>
                ) : !isLoading && <div className="py-24 text-center text-white/20 uppercase tracking-widest font-black text-xs">輸入 Email 開始查詢</div>}
              </div>
            </motion.div>
          )}

          {/* 管理後台登入 */}
          {view === 'adminLogin' && (
            <motion.div key="adminLogin" initial={{opacity:0,scale:0.95}} animate={{opacity:1,scale:1}} className="max-w-sm mx-auto py-24">
              <div className="bg-[#121214] border border-white/10 rounded-3xl p-8 shadow-2xl">
                <h3 className="text-xl font-bold mb-6 flex items-center gap-2"><ShieldCheck className="text-purple-400"/>管理者登入</h3>
                <form onSubmit={handleAdminAuth} className="space-y-4">
                  <div>
                    <label className="text-[10px] text-white/40 uppercase font-bold tracking-widest block mb-2">密碼</label>
                    <input autoFocus type="password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} placeholder="請輸入後台管理密碼"
                      className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-purple-500 transition-colors text-sm"/>
                    {loginError && <p className="text-red-400 text-xs mt-2">{loginError}</p>}
                  </div>
                  <div className="flex gap-3 pt-2">
                    <button type="button" onClick={() => setView('events')} className="flex-1 px-4 py-3 bg-white/5 border border-white/10 rounded-xl font-bold text-xs uppercase tracking-widest text-white/40 hover:text-white transition-all">取消</button>
                    <button type="submit" className="flex-1 px-4 py-3 bg-gradient-to-r from-purple-600 to-blue-600 rounded-xl font-bold text-xs uppercase tracking-widest shadow-lg">進入後台</button>
                  </div>
                </form>
              </div>
            </motion.div>
          )}

          {/* 管理後台 */}
          {view === 'admin' && isAdminAuthenticated && (
            <motion.div key="admin" initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} className="max-w-6xl mx-auto space-y-8">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div>
                  <h1 className="text-4xl font-extrabold mb-3 tracking-tight flex items-center gap-3"><LayoutDashboard className="text-purple-400"/>系統管理後台</h1>
                  <p className="text-white/50 uppercase tracking-[0.2em] font-bold text-xs">Administrative Control Panel</p>
                </div>
                <div className="flex items-center gap-3">
                  <button onClick={loadAdminData} className="p-2.5 hover:bg-white/5 rounded-xl transition-colors text-white/40 hover:text-white border border-white/10"><RefreshCw className="w-4 h-4"/></button>
                  <div className="flex bg-white/5 p-1 rounded-2xl border border-white/10">
                    <button onClick={() => setAdminSubView('tickets')} className={`px-6 py-3 rounded-xl text-xs font-bold transition-all uppercase tracking-widest ${adminSubView==='tickets'?'bg-purple-600 text-white shadow-lg':'text-white/40 hover:text-white'}`}>票務管理</button>
                    <button onClick={() => setAdminSubView('orders')} className={`px-6 py-3 rounded-xl text-xs font-bold transition-all uppercase tracking-widest ${adminSubView==='orders'?'bg-purple-600 text-white shadow-lg':'text-white/40 hover:text-white'}`}>訂單列表</button>
                  </div>
                </div>
              </div>

              {adminSubView === 'orders' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {[
                    { label: '總購票訂單', val: adminOrders.length, icon: <CreditCard className="w-5 h-5"/> },
                    { label: '總收入統計', val: `NT$ ${totalRevenue.toLocaleString()}`, icon: <TrendingUp className="w-5 h-5"/> },
                    { label: '今日新訂單', val: getTodayTWOrders(adminOrders), icon: <Users className="w-5 h-5"/> }
                  ].map((stat, i) => (
                    <div key={i} className="bg-white/[0.03] border border-white/10 rounded-3xl p-6 flex items-center gap-4">
                      <div className="p-4 rounded-2xl bg-purple-500/10 text-purple-400">{stat.icon}</div>
                      <div>
                        <div className="text-[10px] text-white/30 uppercase font-black tracking-widest mb-1">{stat.label}</div>
                        <div className="text-2xl font-bold font-mono">{stat.val}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pb-24">
                {isLoading ? (
                  <div className="text-center py-24 text-white/30"><Loader2 className="w-8 h-8 animate-spin mx-auto mb-4"/>載入中...</div>
                ) : adminSubView === 'tickets' ? (
                  <div className="grid grid-cols-1 gap-4">
                    {dbEvents.map((event) => {
                      const soldCount = event.tickets_total - event.tickets_available;
                      const progress = event.tickets_total > 0 ? Math.min(100, Math.round((soldCount / event.tickets_total) * 100)) : 0;
                      return (
                        <div key={event.id} className="bg-white/[0.03] border border-white/10 rounded-3xl p-6 flex flex-col md:flex-row md:items-center gap-8">
                          <div className="w-16 h-16 bg-white/5 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0">{getTypeEmoji(event.type)}</div>
                          <div className="flex-1 min-w-0">
                            <h4 className="text-lg font-bold truncate mb-2">{event.title}</h4>
                            <div className="flex items-center gap-6 text-xs text-white/40 font-bold uppercase tracking-widest mb-4">
                              <span>總計 {event.tickets_total}</span>
                              <span className="text-purple-400">已售 {soldCount}</span>
                              <span className={event.tickets_available <= 10 ? 'text-red-400' : 'text-green-400'}>剩餘 {event.tickets_available}</span>
                              <span className="text-white/20">{progress}%</span>
                            </div>
                            <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                              <motion.div initial={{width:0}} animate={{width:`${progress}%`}} className="h-full bg-gradient-to-r from-purple-600 to-blue-500 rounded-full"/>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 md:border-l border-white/10 md:pl-8">
                            <div>
                              <label className="block text-[10px] text-white/30 uppercase font-black mb-1">調整剩餘票數</label>
                              <input type="number" min="0" max={event.tickets_total}
                                value={ticketInputs[event.id] ?? event.tickets_available}
                                onChange={(e) => setTicketInputs(p => ({...p, [event.id]: e.target.value}))}
                                className="w-24 bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-purple-500 text-center font-mono"/>
                            </div>
                            <div className="flex flex-col items-center gap-1">
                              <button onClick={() => updateTickets(event.id)} className="mt-4 px-4 py-2.5 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold rounded-xl transition-colors uppercase tracking-widest">更新</button>
                              {updateMsg[event.id] && <span className="text-[10px] text-green-400 font-bold">{updateMsg[event.id]}</span>}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {adminOrders.length === 0 ? (
                      <div className="py-24 text-center text-white/20 uppercase tracking-widest font-black text-xs">尚無訂單資料</div>
                    ) : adminOrders.map((order) => (
                      <div key={order.id} className="bg-white/[0.02] border border-white/5 rounded-2xl p-6 flex flex-col md:flex-row md:items-center gap-6 hover:bg-white/[0.04] transition-all">
                        <div className="flex-1 space-y-3">
                          <div className="flex items-center gap-3 flex-wrap">
                            <span className="font-black text-xs text-white/20 font-mono">#{String(order.id).slice(0,8)}</span>
                            <h5 className="font-extrabold text-sm">{order.events?.title}</h5>
                            <span className={`text-[8px] px-2 py-0.5 rounded uppercase font-black tracking-widest border ${order.status==='confirmed'?'bg-green-500/10 text-green-400 border-green-500/20':'bg-yellow-500/10 text-yellow-400 border-yellow-500/20'}`}>
                              {order.status==='confirmed'?'已確認':'待付款'}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                            <div><div className="text-white/30 uppercase font-black tracking-widest mb-0.5 text-[9px]">購票人</div><div className="font-bold">{order.buyer_name}</div></div>
                            <div><div className="text-white/30 uppercase font-black tracking-widest mb-0.5 text-[9px]">Email</div><div className="text-white/60 truncate max-w-[140px]">{order.buyer_email}</div></div>
                            <div><div className="text-white/30 uppercase font-black tracking-widest mb-0.5 text-[9px]">座位 / 數量</div><div className="font-bold">{order.seat_zone} / {order.quantity}張</div></div>
                            <div><div className="text-white/30 uppercase font-black tracking-widest mb-0.5 text-[9px]">購票時間</div><div className="text-white/40 font-mono text-[10px]">{formatTWTime(order.created_at)}</div></div>
                          </div>
                        </div>
                        <div className="md:text-right md:min-w-[120px] pt-4 md:pt-0 border-t md:border-t-0 md:border-l border-white/5 md:pl-6">
                          <div className="text-[10px] text-white/30 uppercase font-black tracking-widest mb-2">合計金額</div>
                          <div className="text-xl font-black font-mono">NT$ {order.total_price?.toLocaleString()}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}

        </AnimatePresence>
      </main>

      <footer className="border-t border-white/5 h-16 flex items-center justify-center text-[10px] text-white/20 uppercase tracking-[0.3em] font-black bg-black/40 backdrop-blur-md">
        &copy; 2026 TICKETPRO. ALL RIGHTS RESERVED.
      </footer>
    </div>
  );
}
