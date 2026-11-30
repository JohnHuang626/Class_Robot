import React, { useState, useEffect, useRef } from 'react';
import { db } from './firebase';
import {
  collection,
  addDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  deleteDoc,
  doc
} from 'firebase/firestore';
import {
  Bot,
  Send,
  Volume2,
  VolumeX,
  Clock,
  Trash2,
  Lock,
  Sparkles,
  CheckCircle2,
  Plus,
  Settings,
  Tv,
  Bell,
  X
} from 'lucide-react';

export default function App() {
  const [mode, setMode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'admin' ? 'admin' : 'tv';
  });

  return mode === 'admin' ? (
    <AdminRemote onSwitchToTv={() => setMode('tv')} />
  ) : (
    <TvDashboard onSwitchToAdmin={() => setMode('admin')} />
  );
}

// ==========================================
// 1. 教室大電視顯示端 (右下角精巧浮動卡片版)
// ==========================================
function TvDashboard({ onSwitchToAdmin }) {
  const [now, setNow] = useState(new Date());
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [notifPermission, setNotifPermission] = useState(
    'Notification' in window ? Notification.permission : 'denied'
  );
  const [activeAlert, setActiveAlert] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const lastTriggeredRef = useRef('');
  const lastDocIdRef = useRef(null);
  const alertTimerRef = useRef(null);

  // 合成清脆「叮咚」提示音
  const playChime = () => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const notes = [659.25, 523.25];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.45);
        gain.gain.setValueAtTime(0.3, ctx.currentTime + idx * 0.45);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.45 + 0.8);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.45);
        osc.stop(ctx.currentTime + idx * 0.45 + 0.85);
      });
    } catch (e) {
      console.log('音效播放受限:', e);
    }
  };

  // 防止螢幕休眠
  useEffect(() => {
    let wakeLock = null;
    const requestWakeLock = async () => {
      try {
        if ('wakeLock' in navigator) {
          wakeLock = await navigator.wakeLock.request('screen');
        }
      } catch (err) {}
    };
    requestWakeLock();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        requestWakeLock();
        document.title = '班級智慧看板';
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  // 讀取每日固定排程
  useEffect(() => {
    const q = query(collection(db, 'schedules'), orderBy('time', 'asc'));
    return onSnapshot(q, (snapshot) => {
      setSchedules(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
  }, []);

  // 每秒更新時鐘 & 比對雲端排程
  useEffect(() => {
    const timer = setInterval(() => {
      const current = new Date();
      setNow(current);

      const hhmm = current.toTimeString().slice(0, 5);
      const todayKey = `${current.toDateString()}-${hhmm}`;

      if (lastTriggeredRef.current !== todayKey) {
        const matched = schedules.find((item) => item.time === hhmm);
        if (matched) {
          lastTriggeredRef.current = todayKey;
          triggerRobot(matched.text, matched.duration || 30, '定時作息提醒');
        }
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [schedules, audioEnabled, notifPermission]);

  // 監聽 iPhone 即時廣播指令
  useEffect(() => {
    const q = query(collection(db, 'reminders'), orderBy('createdAt', 'desc'), limit(1));
    let isInitialLoad = true;

    const unsubscribe = onSnapshot(q, (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const data = change.doc.data();
          const docId = change.doc.id;

          if (isInitialLoad) {
            lastDocIdRef.current = docId;
            return;
          }

          if (docId !== lastDocIdRef.current) {
            lastDocIdRef.current = docId;
            triggerRobot(data.text, data.duration || 30, '導師遠端廣播');
          }
        }
      });
      isInitialLoad = false;
    });

    return () => unsubscribe();
  }, [audioEnabled, notifPermission]);

  // 核心觸發：右下角浮動卡片 + 叮咚鐘聲 + 語音朗讀 + 背景橫幅通知
  const triggerRobot = (text, durationSec, sourceLabel) => {
    if (alertTimerRef.current) clearTimeout(alertTimerRef.current);

    setActiveAlert({
      text,
      sourceLabel,
      durationSec,
      triggeredAt: Date.now()
    });

    if (document.hidden || !document.hasFocus()) {
      document.title = `🚨 【${sourceLabel}】${text}`;
      if ('Notification' in window && Notification.permission === 'granted') {
        const sysNotif = new Notification(`🤖 教室機器人 • ${sourceLabel}`, {
          body: text,
          requireInteraction: true
        });
        sysNotif.onclick = () => {
          sysNotif.close();
        };
      }
    }

    if (audioEnabled) {
      playChime();
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        setTimeout(() => {
          const utterance = new SpeechSynthesisUtterance(
            `各位同學請注意，${text}。再重複一次，${text}`
          );
          utterance.lang = 'zh-TW';
          utterance.rate = 0.92;
          utterance.pitch = 1.1;
          window.speechSynthesis.speak(utterance);
        }, 950);
      }
    }

    alertTimerRef.current = setTimeout(() => {
      setActiveAlert(null);
      document.title = '班級智慧看板';
    }, durationSec * 1000);
  };

  const closeAlert = () => {
    if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
    setActiveAlert(null);
    document.title = '班級智慧看板';
  };

  const enableAllAlerts = async () => {
    setAudioEnabled(true);
    playChime();
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance('教室機器人語音與通知已啟動');
      utterance.lang = 'zh-TW';
      window.speechSynthesis.speak(utterance);
    }

    if ('Notification' in window && Notification.permission !== 'granted') {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-between p-6 md:p-8 select-none overflow-hidden relative">
      {/* 頂部狀態列 */}
      <div className="flex flex-wrap justify-between items-center gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-4 h-4 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-lg md:text-xl font-bold tracking-wider text-slate-300">
            班級智慧看板 • 雲端連線中
          </span>
        </div>

        <div className="flex items-center gap-3">
          {!audioEnabled || notifPermission !== 'granted' ? (
            <button
              onClick={enableAllAlerts}
              className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-5 py-2.5 rounded-xl text-base md:text-lg animate-bounce shadow-lg"
            >
              <Bell className="w-5 h-5" /> 點此啟動語音與跨畫面通知
            </button>
          ) : (
            <div className="flex items-center gap-2 text-emerald-400 bg-emerald-950/50 border border-emerald-800 px-4 py-2 rounded-xl text-sm md:text-base">
              <Volume2 className="w-5 h-5" /> <span>語音 ＋ 角落通知待命中</span>
            </div>
          )}
        </div>
      </div>

      {/* 中央數位時鐘與今日作息 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 my-auto items-center py-6">
        <div className="lg:col-span-2 flex flex-col items-center justify-center bg-slate-900/80 border border-slate-800 rounded-3xl p-8 md:p-12 shadow-2xl">
          <div className="text-2xl md:text-3xl text-sky-400 font-semibold mb-4">
            {now.toLocaleDateString('zh-TW', {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
              weekday: 'long'
            })}
          </div>
          <div className="text-7xl sm:text-9xl xl:text-[11rem] leading-none font-black tracking-tight text-white font-mono">
            {now.toTimeString().slice(0, 5)}
            <span className="text-3xl md:text-5xl text-slate-500 ml-3">
              {now.toTimeString().slice(6, 8)}
            </span>
          </div>
        </div>

        {/* 右側自動排程清單 */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-3xl p-6 h-full flex flex-col justify-center">
          <h2 className="text-2xl font-bold text-amber-400 mb-4 flex items-center gap-2">
            <Clock className="w-6 h-6" /> 每日自動提醒排程
          </h2>
          {schedules.length === 0 ? (
            <div className="text-slate-400 text-base py-8 text-center border border-dashed border-slate-800 rounded-2xl">
              目前尚未設定排程，請用手機遙控器新增
            </div>
          ) : (
            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {schedules.map((item) => (
                <div
                  key={item.id}
                  className="bg-slate-800/80 p-4 rounded-2xl border border-slate-700/50"
                >
                  <div className="text-sky-400 font-mono font-bold text-xl">{item.time}</div>
                  <div className="text-slate-200 text-lg mt-1">{item.text}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 底部狀態列與手機切換入口 */}
      <div className="flex justify-between items-center text-slate-500 text-sm">
        <span>提示：通知將從右下角滑出，不遮擋中央教學畫面</span>
        <button
          onClick={onSwitchToAdmin}
          className="flex items-center gap-1.5 text-slate-400 hover:text-sky-400 bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-800"
        >
          <Settings className="w-4 h-4" /> 手機遙控後台
        </button>
      </div>

      {/* 右下角精巧機器人浮動通知卡片 */}
      {activeAlert && (
        <div
          key={activeAlert.triggeredAt}
          className="fixed bottom-6 right-6 z-50 w-[92vw] max-w-md bg-slate-900/95 backdrop-blur-md border-2 border-sky-400 rounded-3xl shadow-[0_12px_40px_rgba(14,165,233,0.35)] overflow-hidden transition-all duration-300"
        >
          <div className="p-5 flex items-start gap-4">
            <div className="relative shrink-0 mt-1">
              <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-amber-400"></span>
              </span>
              <div className="w-14 h-14 bg-sky-500/20 border-2 border-sky-400 rounded-2xl flex items-center justify-center">
                <Bot className="w-8 h-8 text-sky-300 animate-bounce" />
              </div>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="inline-flex items-center gap-1 bg-sky-400/20 text-sky-300 border border-sky-400/30 text-xs font-bold px-2.5 py-0.5 rounded-full">
                  <Sparkles className="w-3.5 h-3.5" /> {activeAlert.sourceLabel}
                </span>
                <button
                  onClick={closeAlert}
                  className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition"
                  title="關閉通知"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xl font-bold text-white leading-snug break-words">
                {activeAlert.text}
              </p>
            </div>
          </div>

          <div className="h-1.5 w-full bg-slate-800">
            <div
              className="h-full bg-gradient-to-r from-sky-400 to-amber-400"
              style={{
                animation: `shrinkWidth ${activeAlert.durationSec}s linear forwards`
              }}
            />
          </div>

          <style>{`
            @keyframes shrinkWidth {
              from { width: 100%; }
              to { width: 0%; }
            }
          `}</style>
        </div>
      )}
    </div>
  );
}

// ==========================================
// 2. iPhone 手機遠端遙控端 (AdminRemote)
// ==========================================
function AdminRemote({ onSwitchToTv }) {
  const [tab, setTab] = useState('instant');
  const [pin, setPin] = useState(() => localStorage.getItem('robot_pin') || '');

  const [text, setText] = useState('');
  const [duration, setDuration] = useState(30);
  const [sending, setSending] = useState(false);
  const [history, setHistory] = useState([]);

  const [schedTime, setSchedTime] = useState('07:50');
  const [schedText, setSchedText] = useState('');
  const [schedDuration, setSchedDuration] = useState(30);
  const [schedules, setSchedules] = useState([]);
  const [savingSched, setSavingSched] = useState(false);

  const quickTemplates = [
    '請數學小老師現在把習作收齊送到辦公室。',
    '現在請大家安靜自習，不要講話。',
    '請副班長點名並確認未到同學名單。',
    '下一節課要帶圓規與直尺，請大家先準備好。'
  ];

  useEffect(() => {
    const q = query(collection(db, 'reminders'), orderBy('createdAt', 'desc'), limit(5));
    return onSnapshot(q, (snap) => {
      setHistory(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'schedules'), orderBy('time', 'asc'));
    return onSnapshot(q, (snap) => {
      setSchedules(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
  }, []);

  const handleSendInstant = async (e) => {
    e.preventDefault();
    if (!pin.trim()) return alert('請先輸入遙控驗證密碼（預設 8888）！');
    if (!text.trim()) return alert('請輸入要提醒學生的內容！');

    setSending(true);
    localStorage.setItem('robot_pin', pin.trim());

    try {
      await addDoc(collection(db, 'reminders'), {
        text: text.trim(),
        duration: Number(duration),
        pin: pin.trim(),
        createdAt: Date.now()
      });
      setText('');
      alert('已發送！教室畫面右下角已跳出機器人提醒。');
    } catch (err) {
      console.error(err);
      alert('發送失敗！請確認 PIN 碼是否正確，或 Firebase 規則是否已發布。');
    } finally {
      setSending(false);
    }
  };

  const handleAddSchedule = async (e) => {
    e.preventDefault();
    if (!pin.trim()) return alert('請先輸入遙控驗證密碼（預設 8888）！');
    if (!schedTime || !schedText.trim()) return alert('請選擇時間並輸入提醒內容！');

    setSavingSched(true);
    localStorage.setItem('robot_pin', pin.trim());

    try {
      await addDoc(collection(db, 'schedules'), {
        time: schedTime,
        text: schedText.trim(),
        duration: Number(schedDuration),
        pin: pin.trim(),
        createdAt: Date.now()
      });
      setSchedText('');
      alert(`已新增每日 ${schedTime} 自動提醒！`);
    } catch (err) {
      console.error(err);
      alert('新增排程失敗！請確認 PIN 碼與 Firebase schedules 規則是否正確。');
    } finally {
      setSavingSched(false);
    }
  };

  const handleDeleteSchedule = async (id) => {
    if (!pin.trim()) return alert('請先在上方輸入驗證密碼才能刪除！');
    if (!window.confirm('確定要刪除這筆每日排程嗎？')) return;

    try {
      await deleteDoc(doc(db, 'schedules', id));
    } catch (err) {
      console.error(err);
      alert('刪除失敗，請確認密碼與 Firebase 規則！');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white p-5 max-w-md mx-auto pb-16">
      <div className="flex items-center justify-between mb-5 pt-2">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-sky-500/20 rounded-2xl border border-sky-500/40">
            <Bot className="w-7 h-7 text-sky-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold">教室機器人遙控器</h1>
            <p className="text-xs text-slate-400">iPhone 遠端控制中心</p>
          </div>
        </div>
        <button
          onClick={onSwitchToTv}
          className="text-xs flex items-center gap-1 bg-slate-900 border border-slate-700 px-3 py-2 rounded-xl text-slate-300"
        >
          <Tv className="w-3.5 h-3.5" /> 看板畫面
        </button>
      </div>

      <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800 mb-4">
        <label className="text-xs text-slate-400 flex items-center gap-1 mb-1.5">
          <Lock className="w-3.5 h-3.5 text-amber-400" /> 遙控驗證密碼（設定一次自動記憶）
        </label>
        <input
          type="password"
          inputMode="numeric"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="請輸入密碼（預設 8888）"
          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-base text-white focus:border-sky-400 outline-none"
        />
      </div>

      <div className="grid grid-cols-2 gap-2 bg-slate-900 p-1.5 rounded-2xl border border-slate-800 mb-5">
        <button
          type="button"
          onClick={() => setTab('instant')}
          className={`py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 transition ${
            tab === 'instant'
              ? 'bg-sky-500 text-slate-950 shadow'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Send className="w-4 h-4" /> 即時喊話廣播
        </button>
        <button
          type="button"
          onClick={() => setTab('schedule')}
          className={`py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 transition ${
            tab === 'schedule'
              ? 'bg-amber-400 text-slate-950 shadow'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Clock className="w-4 h-4" /> 每日定時排程
        </button>
      </div>

      {tab === 'instant' && (
        <>
          <form
            onSubmit={handleSendInstant}
            className="space-y-4 bg-slate-900 p-5 rounded-2xl border border-slate-800"
          >
            <div>
              <label className="text-xs text-slate-400 mb-1.5 block">
                要讓機器人現在喊什麼？
              </label>
              <textarea
                rows={3}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="點此輸入文字，例如：請小老師把考卷收齊..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-base text-white focus:border-sky-400 outline-none"
              />
            </div>

            <div>
              <span className="text-xs text-slate-400 block mb-2">一鍵帶入常用語：</span>
              <div className="flex flex-wrap gap-2">
                {quickTemplates.map((tpl, i) => (
                  <button
                    type="button"
                    key={i}
                    onClick={() => setText(tpl)}
                    className="text-xs bg-slate-800 active:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg border border-slate-700 text-left"
                  >
                    {tpl.slice(0, 13)}...
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-sm text-slate-300">視窗停留秒數</span>
              <select
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-base text-white"
              >
                <option value={15}>15 秒</option>
                <option value={30}>30 秒</option>
                <option value={60}>60 秒</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={sending}
              className="w-full bg-sky-500 active:bg-sky-400 text-slate-950 font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 text-base shadow-lg transition"
            >
              <Send className="w-5 h-5" /> {sending ? '傳送中...' : '立即呼叫機器人廣播'}
            </button>
          </form>

          <div className="mt-6">
            <h3 className="text-sm font-semibold text-slate-400 mb-3">最近廣播紀錄</h3>
            <div className="space-y-2">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="bg-slate-900/60 border border-slate-800 p-3.5 rounded-xl flex justify-between items-center text-sm"
                >
                  <div>
                    <p className="text-slate-200">{item.text}</p>
                    <span className="text-xs text-slate-500">
                      {new Date(item.createdAt).toLocaleTimeString('zh-TW', {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 ml-2" />
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {tab === 'schedule' && (
        <>
          <form
            onSubmit={handleAddSchedule}
            className="space-y-4 bg-slate-900 p-5 rounded-2xl border border-slate-800"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block">每天觸發時間</label>
                <input
                  type="time"
                  value={schedTime}
                  onChange={(e) => setSchedTime(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-base text-white focus:border-amber-400 outline-none"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block">視窗停留秒數</label>
                <select
                  value={schedDuration}
                  onChange={(e) => setSchedDuration(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-base text-white"
                >
                  <option value={15}>15 秒</option>
                  <option value={30}>30 秒</option>
                  <option value={60}>60 秒</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400 mb-1.5 block">定時提醒內容</label>
              <textarea
                rows={2}
                value={schedText}
                onChange={(e) => setSchedText(e.target.value)}
                placeholder="例如：午休時間到了，請大家趴下休息！"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-base text-white focus:border-amber-400 outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingSched}
              className="w-full bg-amber-400 active:bg-amber-300 text-slate-950 font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 text-base shadow-lg transition"
            >
              <Plus className="w-5 h-5" /> {savingSched ? '儲存中...' : '新增每日固定排程'}
            </button>
          </form>

          <div className="mt-6">
            <h3 className="text-sm font-semibold text-slate-400 mb-3">
              目前已設定的排程（共 {schedules.length} 筆）
            </h3>
            <div className="space-y-2.5">
              {schedules.map((item) => (
                <div
                  key={item.id}
                  className="bg-slate-900 border border-slate-800 p-4 rounded-xl flex justify-between items-center gap-3"
                >
                  <div>
                    <div className="text-amber-400 font-mono font-bold text-lg">{item.time}</div>
                    <p className="text-slate-200 text-sm mt-0.5">{item.text}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteSchedule(item.id)}
                    className="p-2.5 text-rose-400 hover:bg-rose-950/50 rounded-xl border border-rose-900/50 shrink-0"
                    title="刪除此排程"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}