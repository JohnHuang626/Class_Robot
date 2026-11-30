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
  doc,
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
} from 'lucide-react';

// ★ 在這裡自訂每天固定自動跳出的作息提醒 (24小時制 HH:mm)
const DAILY_SCHEDULES = [
  {
    time: '07:50',
    text: '早自習時間到！請大家安靜坐好，各科小老師開始收齊作業。',
    duration: 30,
  },
  {
    time: '12:25',
    text: '午休時間到了，請大家趴下休息，保持教室安靜。',
    duration: 25,
  },
  {
    time: '15:50',
    text: '打掃時間開始！請負責同學確實做好環境清潔與資源回收。',
    duration: 30,
  },
  {
    time: '16:45',
    text: '準備放學囉！請檢查抽屜、關閉門窗與電燈，注意回家安全。',
    duration: 30,
  },
];

export default function App() {
  // 透過網址 ?mode=admin 判斷是否為 iPhone 遙控模式
  const isAdmin =
    new URLSearchParams(window.location.search).get('mode') === 'admin';

  return isAdmin ? <AdminRemote /> : <TvDashboard />;
}

// ==========================================
// 1. 教室大電視顯示端 (TvDashboard)
// ==========================================
function TvDashboard() {
  const [now, setNow] = useState(new Date());
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [activeAlert, setActiveAlert] = useState(null);
  const lastTriggeredRef = useRef(''); // 避免同一分鐘重複觸發固定排程
  const lastDocIdRef = useRef(null); // 記錄最新一筆雲端指令 ID

  // 防止電視螢幕休眠 (Screen Wake Lock API)
  useEffect(() => {
    let wakeLock = null;
    const requestWakeLock = async () => {
      try {
        if ('wakeLock' in navigator) {
          wakeLock = await navigator.wakeLock.request('screen');
        }
      } catch (err) {
        console.log('WakeLock 啟動失敗:', err);
      }
    };
    requestWakeLock();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') requestWakeLock();
    });
  }, []);

  // 每秒更新時鐘 & 檢查固定排程
  useEffect(() => {
    const timer = setInterval(() => {
      const current = new Date();
      setNow(current);

      const hhmm = current.toTimeString().slice(0, 5); // 取得 "HH:mm"
      const todayKey = `${current.toDateString()}-${hhmm}`;

      if (lastTriggeredRef.current !== todayKey) {
        const matched = DAILY_SCHEDULES.find((item) => item.time === hhmm);
        if (matched) {
          lastTriggeredRef.current = todayKey;
          triggerRobot(matched.text, matched.duration, '定時作息提醒');
        }
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [audioEnabled]);

  // 監聽 Firebase 雲端即時指令 (iPhone 發送過來的訊息)
  useEffect(() => {
    const q = query(
      collection(db, 'reminders'),
      orderBy('createdAt', 'desc'),
      limit(1)
    );
    let isInitialLoad = true;

    const unsubscribe = onSnapshot(q, (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const data = change.doc.data();
          const docId = change.doc.id;

          // 剛打開電視網頁時，不重複播報歷史舊訊息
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
  }, [audioEnabled]);

  // 觸發機器人彈窗 + 語音朗讀
  const triggerRobot = (text, durationSec, sourceLabel) => {
    setActiveAlert({ text, sourceLabel });

    // 語音朗讀 (Web Speech API)
    if (audioEnabled && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(`各位同學請注意，${text}`);
      utterance.lang = 'zh-TW';
      utterance.rate = 0.95; // 語速稍慢更清晰
      utterance.pitch = 1.1; // 音調略高較有精神
      window.speechSynthesis.speak(utterance);
    }

    // 時間到自動關閉彈窗
    setTimeout(() => {
      setActiveAlert(null);
    }, durationSec * 1000);
  };

  // 首次點擊解鎖瀏覽器音效權限
  const enableAudio = () => {
    setAudioEnabled(true);
    const utterance = new SpeechSynthesisUtterance('教室小幫手語音系統已啟動');
    utterance.lang = 'zh-TW';
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-between p-8 select-none overflow-hidden relative">
      {/* 頂部狀態列 */}
      <div className="flex justify-between items-center border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-4 h-4 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-xl font-bold tracking-wider text-slate-300">
            302 班級智慧看板 • 雲端連線中
          </span>
        </div>

        {!audioEnabled ? (
          <button
            onClick={enableAudio}
            className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-6 py-3 rounded-xl text-lg animate-bounce shadow-lg"
          >
            <VolumeX className="w-6 h-6" /> 點此啟動語音播報音效
          </button>
        ) : (
          <div className="flex items-center gap-2 text-emerald-400 bg-emerald-950/50 border border-emerald-800 px-4 py-2 rounded-xl">
            <Volume2 className="w-5 h-5" /> <span>語音待命中</span>
          </div>
        )}
      </div>

      {/* 中央超大數位時鐘與今日作息 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 my-auto items-center">
        <div className="lg:col-span-2 flex flex-col items-center justify-center bg-slate-900/80 border border-slate-800 rounded-3xl p-12 shadow-2xl">
          <div className="text-3xl text-sky-400 font-semibold mb-4">
            {now.toLocaleDateString('zh-TW', {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
              weekday: 'long',
            })}
          </div>
          <div className="text-[11rem] leading-none font-black tracking-tight text-white font-mono">
            {now.toTimeString().slice(0, 5)}
            <span className="text-5xl text-slate-500 ml-3">
              {now.toTimeString().slice(6, 8)}
            </span>
          </div>
        </div>

        {/* 右側自動排程清單 */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-3xl p-6 h-full flex flex-col justify-center">
          <h2 className="text-2xl font-bold text-amber-400 mb-4 flex items-center gap-2">
            <Clock className="w-6 h-6" /> 今日自動提醒排程
          </h2>
          <div className="space-y-3">
            {DAILY_SCHEDULES.map((item, idx) => (
              <div
                key={idx}
                className="bg-slate-800/80 p-4 rounded-2xl border border-slate-700/50"
              >
                <div className="text-sky-400 font-mono font-bold text-xl">
                  {item.time}
                </div>
                <div className="text-slate-200 text-lg mt-1">{item.text}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 底部提示 */}
      <div className="text-center text-slate-500 text-sm">
        系統全自動運行中 • 支援導師遠端即時插播
      </div>

      {/* ★ 機器人全螢幕彈窗動畫 */}
      {activeAlert && (
        <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-md z-50 flex items-center justify-center p-8 animate-fadeIn">
          <div className="bg-gradient-to-br from-indigo-900 via-slate-900 to-slate-950 border-4 border-sky-400 rounded-[2.5rem] max-w-5xl w-full p-12 shadow-[0_0_80px_rgba(56,189,248,0.4)] flex flex-col items-center text-center relative">
            {/* 標籤 */}
            <div className="bg-sky-400 text-slate-950 font-black px-6 py-2 rounded-full text-xl mb-6 flex items-center gap-2">
              <Sparkles className="w-6 h-6" /> {activeAlert.sourceLabel}
            </div>

            {/* 機器人頭像動畫 */}
            <div className="w-40 h-40 bg-sky-500/20 border-4 border-sky-400 rounded-full flex items-center justify-center mb-8 animate-bounce">
              <Bot className="w-24 h-24 text-sky-300" />
            </div>

            {/* 提醒文字 */}
            <div className="text-5xl md:text-6xl font-black text-white leading-snug tracking-wide">
              {activeAlert.text}
            </div>

            <button
              onClick={() => setActiveAlert(null)}
              className="mt-10 bg-slate-800 hover:bg-slate-700 text-slate-300 px-8 py-3 rounded-xl text-xl border border-slate-600"
            >
              知道了（關閉視窗）
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ==========================================
// 2. iPhone 手機遠端遙控端 (AdminRemote)
// ==========================================
function AdminRemote() {
  const [pin, setPin] = useState(() => localStorage.getItem('robot_pin') || '');
  const [text, setText] = useState('');
  const [duration, setDuration] = useState(30);
  const [sending, setSending] = useState(false);
  const [history, setHistory] = useState([]);

  // 快捷常用指令
  const quickTemplates = [
    '請數學小老師現在把習作收齊送到辦公室。',
    '現在請大家安靜自習，不要講話。',
    '請副班長點名並確認未到同學名單。',
    '下一節課要帶圓規與直尺，請大家先準備好。',
  ];

  useEffect(() => {
    const q = query(
      collection(db, 'reminders'),
      orderBy('createdAt', 'desc'),
      limit(5)
    );
    return onSnapshot(q, (snap) => {
      setHistory(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
  }, []);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!text.trim() || !pin.trim()) return alert('請輸入密碼與提醒內容！');

    setSending(true);
    localStorage.setItem('robot_pin', pin); // 記住密碼免重複輸入

    try {
      await addDoc(collection(db, 'reminders'), {
        text: text.trim(),
        duration: Number(duration),
        pin: pin.trim(),
        createdAt: Date.now(),
      });
      setText('');
      alert('已發送！教室大電視已跳出機器人提醒。');
    } catch (err) {
      alert('發送失敗，請確認密碼是否正確（預設 8888）！');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white p-5 max-w-md mx-auto">
      <div className="flex items-center gap-3 mb-6 pt-2">
        <div className="p-3 bg-sky-500/20 rounded-2xl border border-sky-500/40">
          <Bot className="w-8 h-8 text-sky-400" />
        </div>
        <div>
          <h1 className="text-xl font-bold">教室機器人遙控器</h1>
          <p className="text-xs text-slate-400">遠端即時推播至班級大電視</p>
        </div>
      </div>

      <form
        onSubmit={handleSend}
        className="space-y-4 bg-slate-900 p-5 rounded-2xl border border-slate-800"
      >
        {/* 密碼設定 */}
        <div>
          <label className="text-xs text-slate-400 flex items-center gap-1 mb-1">
            <Lock className="w-3.5 h-3.5" /> 遙控驗證密碼（自動記憶）
          </label>
          <input
            type="password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="輸入 Firebase 設定的密碼"
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-white focus:border-sky-400 outline-none"
          />
        </div>

        {/* 提醒內容 */}
        <div>
          <label className="text-xs text-slate-400 mb-1 block">
            要讓機器人喊什麼？
          </label>
          <textarea
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="例如：請小老師把考卷收齊..."
            className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-white text-base focus:border-sky-400 outline-none"
          />
        </div>

        {/* 快捷按鈕 */}
        <div>
          <span className="text-xs text-slate-400 block mb-2">
            一鍵帶入常用語：
          </span>
          <div className="flex flex-wrap gap-2">
            {quickTemplates.map((tpl, i) => (
              <button
                type="button"
                key={i}
                onClick={() => setText(tpl)}
                className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg border border-slate-700 text-left"
              >
                {tpl.slice(0, 12)}...
              </button>
            ))}
          </div>
        </div>

        {/* 停留秒數 */}
        <div className="flex items-center justify-between pt-2">
          <span className="text-sm text-slate-300">視窗停留秒數</span>
          <select
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-white"
          >
            <option value={15}>15 秒</option>
            <option value={30}>30 秒</option>
            <option value={60}>60 秒</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={sending}
          className="w-full bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 text-lg shadow-lg active:scale-95 transition"
        >
          <Send className="w-5 h-5" />{' '}
          {sending ? '傳送中...' : '立即呼叫機器人廣播'}
        </button>
      </form>

      {/* 最近發送紀錄 */}
      <div className="mt-6">
        <h3 className="text-sm font-semibold text-slate-400 mb-3">
          最近發送紀錄
        </h3>
        <div className="space-y-2">
          {history.map((item) => (
            <div
              key={item.id}
              className="bg-slate-900/60 border border-slate-800 p-3 rounded-xl flex justify-between items-center text-sm"
            >
              <div>
                <p className="text-slate-200">{item.text}</p>
                <span className="text-xs text-slate-500">
                  {new Date(item.createdAt).toLocaleTimeString('zh-TW', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 ml-2" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
