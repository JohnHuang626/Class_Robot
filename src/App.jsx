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
  Clock,
  Trash2,
  Lock,
  CheckCircle2,
  Plus,
  RotateCcw,
  Eraser
} from 'lucide-react';

// 預設常用廣播指令
const QUICK_TEMPLATES = [
  { label: '請班長到學務處', text: '請班長到學務處。' },
  { label: '請 ___ 到學務處', text: '請  到學務處。', cursorOffset: 2 }, // 自動將游標停在空格中間
  { label: '安靜自修維持秩序', text: '請安靜自修，幹部維持秩序。' },
  { label: '準備下堂課物品', text: '將下堂課的上課物品準備好，安靜等老師。' },
  { label: '開始做掃地工作', text: '開始做掃地工作。' }
];

export default function App() {
  const [tab, setTab] = useState('instant'); // 'instant' | 'schedule'
  const [pin, setPin] = useState(() => localStorage.getItem('robot_pin') || '');
  const [nowTime, setNowTime] = useState(() => new Date().toTimeString().slice(0, 5));

  // 即時廣播狀態
  const [text, setText] = useState('');
  const [duration, setDuration] = useState(30);
  const [sending, setSending] = useState(false);
  const [history, setHistory] = useState([]);
  const textareaRef = useRef(null);

  // 每日排程狀態
  const [schedTime, setSchedTime] = useState('07:50');
  const [schedText, setSchedText] = useState('');
  const [schedDuration, setSchedDuration] = useState(30);
  const [schedules, setSchedules] = useState([]);
  const [savingSched, setSavingSched] = useState(false);

  // 迷你時鐘（每 10 秒更新一次即可，不佔畫面空間）
  useEffect(() => {
    const timer = setInterval(() => {
      setNowTime(new Date().toTimeString().slice(0, 5));
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  // 監聽最近 5 筆廣播紀錄
  useEffect(() => {
    const q = query(collection(db, 'reminders'), orderBy('createdAt', 'desc'), limit(5));
    return onSnapshot(q, (snap) => {
      setHistory(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
  }, []);

  // 監聽每日定時排程
  useEffect(() => {
    const q = query(collection(db, 'schedules'), orderBy('time', 'asc'));
    return onSnapshot(q, (snap) => {
      setSchedules(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
  }, []);

  // 點擊預設常用語（支援自動定位游標到空格處）
  const handleSelectTemplate = (tpl) => {
    setText(tpl.text);
    if (textareaRef.current) {
      textareaRef.current.focus();
      if (typeof tpl.cursorOffset === 'number') {
        setTimeout(() => {
          textareaRef.current.setSelectionRange(tpl.cursorOffset, tpl.cursorOffset);
        }, 10);
      }
    }
  };

  // 發送即時廣播
  const handleSendInstant = async (e) => {
    e.preventDefault();
    if (!pin.trim()) return alert('請先輸入驗證密碼（預設 8888）！');
    if (!text.trim()) return alert('請輸入要廣播的內容！');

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
      if (navigator.vibrate) navigator.vibrate(50); // 手機微震動回饋
    } catch (err) {
      console.error(err);
      alert('發送失敗！請確認密碼是否正確（預設 8888）。');
    } finally {
      setSending(false);
    }
  };

  // 新增每日定時排程
  const handleAddSchedule = async (e) => {
    e.preventDefault();
    if (!pin.trim()) return alert('請先輸入驗證密碼（預設 8888）！');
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
      if (navigator.vibrate) navigator.vibrate(50);
    } catch (err) {
      console.error(err);
      alert('新增失敗！請確認密碼與 Firebase 規則。');
    } finally {
      setSavingSched(false);
    }
  };

  // 刪除排程
  const handleDeleteSchedule = async (id) => {
    if (!pin.trim()) return alert('請先輸入驗證密碼才能刪除！');
    if (!window.confirm('確定要刪除這筆每日排程嗎？')) return;

    try {
      await deleteDoc(doc(db, 'schedules', id));
    } catch (err) {
      console.error(err);
      alert('刪除失敗，請確認密碼！');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white px-4 py-3 max-w-md mx-auto pb-16 select-none">
      {/* 精簡頂部列：標題 + 迷你時間 + PIN 碼 */}
      <div className="flex items-center justify-between gap-2 mb-3 bg-slate-900/90 px-3.5 py-2.5 rounded-2xl border border-slate-800">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
          <Bot className="w-5 h-5 text-sky-400" />
          <span className="font-bold text-base tracking-wide">302 廣播遙控</span>
          <span className="text-xs font-mono text-slate-400 bg-slate-950 px-2 py-0.5 rounded-md border border-slate-800">
            {nowTime}
          </span>
        </div>

        {/* 精簡 PIN 碼輸入 */}
        <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-700/80 rounded-xl px-2.5 py-1 w-28">
          <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <input
            type="password"
            inputMode="numeric"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="密碼"
            className="w-full bg-transparent text-sm text-white outline-none font-mono"
          />
        </div>
      </div>

      {/* 功能分頁切換 */}
      <div className="grid grid-cols-2 gap-1.5 bg-slate-900 p-1 rounded-2xl border border-slate-800 mb-4">
        <button
          type="button"
          onClick={() => setTab('instant')}
          className={`py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 transition ${
            tab === 'instant'
              ? 'bg-sky-500 text-slate-950 shadow'
              : 'text-slate-400 active:text-white'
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
              : 'text-slate-400 active:text-white'
          }`}
        >
          <Clock className="w-4 h-4" /> 每日定時排程 ({schedules.length})
        </button>
      </div>

      {/* ========================================== */}
      {/* 分頁 1：即時喊話廣播                       */}
      {/* ========================================== */}
      {tab === 'instant' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSendInstant}
            className="space-y-3.5 bg-slate-900 p-4 rounded-2xl border border-slate-800"
          >
            {/* 常用廣播快捷鍵 */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-slate-400">常用廣播（點擊帶入）：</span>
                {text && (
                  <button
                    type="button"
                    onClick={() => setText('')}
                    className="text-xs text-slate-400 hover:text-rose-400 flex items-center gap-1"
                  >
                    <Eraser className="w-3 h-3" /> 清空
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2">
                {QUICK_TEMPLATES.map((tpl, idx) => (
                  <button
                    type="button"
                    key={idx}
                    onClick={() => handleSelectTemplate(tpl)}
                    className="w-full text-left text-sm bg-slate-800/90 active:bg-sky-500/20 active:border-sky-400 text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 transition flex items-center justify-between"
                  >
                    <span>
                      <span className="text-sky-400 font-mono font-bold mr-2">{idx + 1}.</span>
                      {tpl.label}
                    </span>
                    <span className="text-[11px] text-slate-400">帶入</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 訊息輸入框 */}
            <div>
              <textarea
                ref={textareaRef}
                rows={3}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="輸入廣播內容，或點擊上方快捷按鈕..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-base text-white focus:border-sky-400 outline-none leading-relaxed"
              />
            </div>

            {/* 停留秒數 + 發送按鈕 */}
            <div className="flex items-center gap-2.5 pt-1">
              <select
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-3.5 text-sm text-slate-200 shrink-0 outline-none"
              >
                <option value={15}>停留 15秒</option>
                <option value={30}>停留 30秒</option>
                <option value={60}>停留 60秒</option>
              </select>

              <button
                type="submit"
                disabled={sending}
                className="flex-1 bg-sky-500 active:bg-sky-400 disabled:opacity-50 text-slate-950 font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 text-base shadow-lg transition"
              >
                <Send className="w-5 h-5" />
                {sending ? '傳送中...' : '立即廣播'}
              </button>
            </div>
          </form>

          {/* 最近發送紀錄（點擊可快速重發） */}
          <div>
            <h3 className="text-xs font-semibold text-slate-400 mb-2 px-1">
              最近廣播（點擊右側圖示可再次發送）
            </h3>
            <div className="space-y-2">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="bg-slate-900/70 border border-slate-800/90 px-3.5 py-2.5 rounded-xl flex justify-between items-center gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-slate-200 text-sm truncate">{item.text}</p>
                    <span className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                      <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                      {new Date(item.createdAt).toLocaleTimeString('zh-TW', {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setText(item.text)}
                    className="p-2 text-slate-400 active:text-sky-400 bg-slate-800 rounded-lg shrink-0"
                    title="帶入此句"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* 分頁 2：每日定時排程管理                   */}
      {/* ========================================== */}
      {tab === 'schedule' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddSchedule}
            className="space-y-3.5 bg-slate-900 p-4 rounded-2xl border border-slate-800"
          >
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs text-slate-400 mb-1 block">觸發時間</label>
                <input
                  type="time"
                  value={schedTime}
                  onChange={(e) => setSchedTime(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-base text-white focus:border-amber-400 outline-none"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">卡片停留</label>
                <select
                  value={schedDuration}
                  onChange={(e) => setSchedDuration(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-base text-white outline-none"
                >
                  <option value={15}>15 秒</option>
                  <option value={30}>30 秒</option>
                  <option value={60}>60 秒</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400 mb-1 block">排程提醒內容</label>
              <textarea
                rows={2}
                value={schedText}
                onChange={(e) => setSchedText(e.target.value)}
                placeholder="例如：開始做掃地工作。"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-base text-white focus:border-amber-400 outline-none"
              />
              {/* 排程也可快速點選常用語 */}
              <div className="flex flex-wrap gap-1.5 mt-2">
                {QUICK_TEMPLATES.filter((t) => !t.cursorOffset).map((tpl, i) => (
                  <button
                    type="button"
                    key={i}
                    onClick={() => setSchedText(tpl.text)}
                    className="text-xs bg-slate-800 active:bg-slate-700 text-slate-300 px-2.5 py-1.5 rounded-lg border border-slate-700"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSched}
              className="w-full bg-amber-400 active:bg-amber-300 text-slate-950 font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 text-base shadow-lg transition"
            >
              <Plus className="w-5 h-5" /> {savingSched ? '儲存中...' : '新增每日排程'}
            </button>
          </form>

          {/* 已設定的排程清單 */}
          <div>
            <h3 className="text-xs font-semibold text-slate-400 mb-2 px-1">
              教室儀表板每日自動執行清單
            </h3>
            {schedules.length === 0 ? (
              <div className="text-center text-slate-500 text-sm py-8 bg-slate-900/40 rounded-2xl border border-dashed border-slate-800">
                目前尚無定時排程
              </div>
            ) : (
              <div className="space-y-2">
                {schedules.map((item) => (
                  <div
                    key={item.id}
                    className="bg-slate-900 border border-slate-800 px-4 py-3 rounded-xl flex justify-between items-center gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-amber-400 font-mono font-bold text-lg">
                          {item.time}
                        </span>
                        <span className="text-[11px] text-slate-500 bg-slate-950 px-2 py-0.5 rounded">
                          {item.duration || 30}秒
                        </span>
                      </div>
                      <p className="text-slate-200 text-sm mt-0.5">{item.text}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteSchedule(item.id)}
                      className="p-2.5 text-rose-400 active:bg-rose-950/60 rounded-xl border border-rose-900/40 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}