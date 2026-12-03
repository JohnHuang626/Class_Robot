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
  setDoc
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
  Eraser,
  CalendarClock,
  Zap,
  Pencil,
  Check,
  X,
  ArrowUp,
  ArrowDown,
  Volume2,
  VolumeX
} from 'lucide-react';

// 初始預設常用廣播指令（雲端尚未儲存過自訂清單時顯示）
const DEFAULT_TEMPLATES = [
  { id: 'tpl-1', label: '請班長到學務處', text: '請班長到學務處。' },
  { id: 'tpl-2', label: '請 ___ 到學務處', text: '請  到學務處。', cursorOffset: 2 },
  { id: 'tpl-3', label: '安靜自修維持秩序', text: '請安靜自修，幹部維持秩序。' },
  { id: 'tpl-4', label: '準備下堂課物品', text: '將下堂課的上課物品準備好，安靜等老師。' },
  { id: 'tpl-5', label: '開始做掃地工作', text: '開始做掃地工作。' }
];

function getDefaultDelayTime() {
  const d = new Date(Date.now() + 10 * 60 * 1000);
  return d.toTimeString().slice(0, 5);
}

export default function App() {
  const [tab, setTab] = useState('instant'); // 'instant' | 'schedule'
  const [pin, setPin] = useState(() => localStorage.getItem('robot_pin') || '');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // 常用廣播指令清單（從 Firebase 同步）
  const [templates, setTemplates] = useState(DEFAULT_TEMPLATES);
  const [isEditingTpl, setIsEditingTpl] = useState(false);
  const [draftTemplates, setDraftTemplates] = useState([]);
  const [newTplText, setNewTplText] = useState('');
  const [savingTpl, setSavingTpl] = useState(false);

  // 廣播模式與聲音模式（預設為 false：無聲純文字彈窗）
  const [sendMode, setSendMode] = useState('now');
  const [delayTime, setDelayTime] = useState(getDefaultDelayTime);
  const [withSound, setWithSound] = useState(false);

  // 廣播與歷史狀態
  const [text, setText] = useState('');
  const [duration, setDuration] = useState(30);
  const [sending, setSending] = useState(false);
  const [reminders, setReminders] = useState([]);
  const textareaRef = useRef(null);

  // 每日固定排程狀態（預設為 false：無聲純文字）
  const [schedTime, setSchedTime] = useState('07:50');
  const [schedText, setSchedText] = useState('');
  const [schedDuration, setSchedDuration] = useState(30);
  const [schedWithSound, setSchedWithSound] = useState(false);
  const [schedules, setSchedules] = useState([]);
  const [savingSched, setSavingSched] = useState(false);

  // 每 5 秒刷新目前時間
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  // 監聽 Firebase 雲端儲存的「常用廣播指令」
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'quick_templates'), (docSnap) => {
      if (docSnap.exists() && Array.isArray(docSnap.data().list)) {
        setTemplates(docSnap.data().list);
      } else {
        setTemplates(DEFAULT_TEMPLATES);
      }
    });
    return () => unsub();
  }, []);

  // 監聽最近 15 筆廣播紀錄
  useEffect(() => {
    const q = query(collection(db, 'reminders'), orderBy('createdAt', 'desc'), limit(15));
    return onSnapshot(q, (snap) => {
      setReminders(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
  }, []);

  // 監聽每日定時排程
  useEffect(() => {
    const q = query(collection(db, 'schedules'), orderBy('time', 'asc'));
    return onSnapshot(q, (snap) => {
      setSchedules(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
  }, []);

  const pendingDelayed = reminders
    .filter((r) => r.type === 'delayed' && r.triggerAt > nowMs)
    .sort((a, b) => a.triggerAt - b.triggerAt);

  const pastHistory = reminders
    .filter((r) => r.type !== 'delayed' || r.triggerAt <= nowMs)
    .slice(0, 5);

  // 點擊常用語帶入輸入框
  const handleSelectTemplate = (tpl) => {
    setText(tpl.text);
    if (textareaRef.current) {
      textareaRef.current.focus();
      const doubleSpaceIdx = tpl.text.indexOf('  ');
      if (doubleSpaceIdx !== -1) {
        setTimeout(() => {
          textareaRef.current.setSelectionRange(doubleSpaceIdx + 1, doubleSpaceIdx + 1);
        }, 10);
      } else if (typeof tpl.cursorOffset === 'number') {
        setTimeout(() => {
          textareaRef.current.setSelectionRange(tpl.cursorOffset, tpl.cursorOffset);
        }, 10);
      }
    }
  };

  // --- 常用廣播指令編輯功能 ---
  const openTemplateEditor = () => {
    setDraftTemplates(templates.map((t) => ({ ...t })));
    setNewTplText('');
    setIsEditingTpl(true);
  };

  const handleAddDraftTemplate = () => {
    const trimmed = newTplText.trim();
    if (!trimmed) return;
    setDraftTemplates((prev) => [
      ...prev,
      {
        id: 'tpl-' + Date.now(),
        label: trimmed,
        text: trimmed
      }
    ]);
    setNewTplText('');
  };

  const handleUpdateDraftText = (id, val) => {
    setDraftTemplates((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, label: val, text: val } : item
      )
    );
  };

  const handleDeleteDraftTemplate = (id) => {
    setDraftTemplates((prev) => prev.filter((item) => item.id !== id));
  };

  const handleMoveDraftTemplate = (index, direction) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= draftTemplates.length) return;
    const copy = [...draftTemplates];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    setDraftTemplates(copy);
  };

  const handleSaveTemplates = async () => {
    if (!pin.trim()) return alert('請先在右上角輸入驗證密碼（預設 8888）才能儲存常用語！');

    const cleaned = draftTemplates
      .map((item) => ({
        id: item.id,
        label: item.text.trim(),
        text: item.text.trim()
      }))
      .filter((item) => item.text.length > 0);

    setSavingTpl(true);
    localStorage.setItem('robot_pin', pin.trim());

    try {
      await setDoc(doc(db, 'settings', 'quick_templates'), {
        list: cleaned,
        pin: pin.trim(),
        updatedAt: Date.now()
      });
      setIsEditingTpl(false);
      if (navigator.vibrate) navigator.vibrate(50);
    } catch (err) {
      console.error(err);
      alert('儲存失敗！請確認密碼是否正確（預設 8888），或 Firebase settings 規則是否已發布。');
    } finally {
      setSavingTpl(false);
    }
  };

  const handleResetDefaultTemplates = () => {
    if (!window.confirm('確定要將清單恢復為系統最初的 5 筆預設指令嗎？（需按儲存才會生效）')) return;
    setDraftTemplates(DEFAULT_TEMPLATES.map((t) => ({ ...t })));
  };

  // 送出廣播（含 withSound 聲音模式控制）
  const handleSendBroadcast = async (e) => {
    e.preventDefault();
    if (!pin.trim()) return alert('請先輸入驗證密碼（預設 8888）！');
    if (!text.trim()) return alert('請輸入要廣播的內容！');

    let payload = {
      text: text.trim(),
      duration: Number(duration),
      withSound: Boolean(withSound),
      pin: pin.trim(),
      createdAt: Date.now()
    };

    if (sendMode === 'delay') {
      if (!delayTime) return alert('請選擇預約廣播的時間！');
      const [hh, mm] = delayTime.split(':').map(Number);
      const targetDate = new Date();
      targetDate.setHours(hh, mm, 0, 0);

      if (targetDate.getTime() <= Date.now()) {
        return alert(`預約時間（${delayTime}）已經過了，請選擇未來的時間！`);
      }

      payload = {
        ...payload,
        type: 'delayed',
        triggerTimeStr: delayTime,
        triggerAt: targetDate.getTime()
      };
    } else {
      payload = {
        ...payload,
        type: 'instant'
      };
    }

    setSending(true);
    localStorage.setItem('robot_pin', pin.trim());

    try {
      await addDoc(collection(db, 'reminders'), payload);
      setText('');
      if (navigator.vibrate) navigator.vibrate(50);
      if (sendMode === 'delay') {
        alert(`已預約今日 ${delayTime} ${withSound ? '有聲' : '無聲純文字'}廣播！現在可以放心關閉手機網頁，時間到教室會自動執行。`);
      }
    } catch (err) {
      console.error(err);
      alert('傳送失敗！請確認密碼是否正確（預設 8888）。');
    } finally {
      setSending(false);
    }
  };

  const handleCancelDelayed = async (id) => {
    if (!pin.trim()) return alert('請先在上方輸入驗證密碼才能取消！');
    if (!window.confirm('確定要取消這筆預約廣播嗎？')) return;
    try {
      await deleteDoc(doc(db, 'reminders', id));
    } catch (err) {
      alert('取消失敗，請確認密碼！');
    }
  };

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
        withSound: Boolean(schedWithSound),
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

  const handleDeleteSchedule = async (id) => {
    if (!pin.trim()) return alert('請先輸入驗證密碼才能刪除！');
    if (!window.confirm('確定要刪除這筆每日排程嗎？')) return;
    try {
      await deleteDoc(doc(db, 'schedules', id));
    } catch (err) {
      alert('刪除失敗，請確認密碼！');
    }
  };

  const nowTimeStr = new Date(nowMs).toTimeString().slice(0, 5);

  return (
    <div className="min-h-screen bg-slate-950 text-white px-4 py-3 max-w-md mx-auto pb-16 select-none">
      {/* 精簡頂部列 */}
      <div className="flex items-center justify-between gap-2 mb-3 bg-slate-900/90 px-3.5 py-2.5 rounded-2xl border border-slate-800">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
          <Bot className="w-5 h-5 text-sky-400" />
          <span className="font-bold text-base tracking-wide">302 廣播遙控</span>
          <span className="text-xs font-mono text-slate-400 bg-slate-950 px-2 py-0.5 rounded-md border border-slate-800">
            {nowTimeStr}
          </span>
        </div>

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

      {/* 主分頁切換 */}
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
          <Send className="w-4 h-4" /> 單次廣播 / 預約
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
          <Clock className="w-4 h-4" /> 每日固定排程 ({schedules.length})
        </button>
      </div>

      {/* ========================================== */}
      {/* 分頁 1：單次廣播（支援立即 & 預約 & 有聲/無聲） */}
      {/* ========================================== */}
      {tab === 'instant' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSendBroadcast}
            className="space-y-3.5 bg-slate-900 p-4 rounded-2xl border border-slate-800"
          >
            {/* 常用廣播快捷鍵區塊 */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-slate-400">
                  {isEditingTpl ? '編輯常用廣播清單：' : '常用廣播（點擊帶入）：'}
                </span>

                {!isEditingTpl ? (
                  <div className="flex items-center gap-2">
                    {text && (
                      <button
                        type="button"
                        onClick={() => setText('')}
                        className="text-xs text-slate-400 hover:text-rose-400 flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/80"
                      >
                        <Eraser className="w-3 h-3" /> 清空
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={openTemplateEditor}
                      className="text-xs text-sky-400 active:bg-sky-500/20 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-950/50 border border-sky-500/30 font-medium"
                    >
                      <Pencil className="w-3 h-3" /> 編輯常用語
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsEditingTpl(false)}
                      className="text-xs text-slate-400 px-2.5 py-1 rounded-lg bg-slate-800 flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" /> 取消
                    </button>
                    <button
                      type="button"
                      disabled={savingTpl}
                      onClick={handleSaveTemplates}
                      className="text-xs text-slate-950 font-bold px-3 py-1 rounded-lg bg-emerald-400 active:bg-emerald-300 flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" /> {savingTpl ? '儲存中' : '儲存'}
                    </button>
                  </div>
                )}
              </div>

              {!isEditingTpl ? (
                <div className="grid grid-cols-1 gap-2">
                  {templates.length === 0 ? (
                    <div className="text-center text-xs text-slate-500 py-4 border border-dashed border-slate-800 rounded-xl">
                      尚無常用指令，請點右上角「編輯常用語」新增
                    </div>
                  ) : (
                    templates.map((tpl, idx) => (
                      <button
                        type="button"
                        key={tpl.id || idx}
                        onClick={() => handleSelectTemplate(tpl)}
                        className="w-full text-left text-sm bg-slate-800/90 active:bg-sky-500/20 active:border-sky-400 text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 transition flex items-center justify-between gap-2"
                      >
                        <span className="truncate">
                          <span className="text-sky-400 font-mono font-bold mr-2">{idx + 1}.</span>
                          {tpl.label}
                        </span>
                        <span className="text-[11px] text-slate-400 shrink-0">帶入</span>
                      </button>
                    ))
                  )}
                </div>
              ) : (
                <div className="bg-slate-950/90 p-3 rounded-xl border border-sky-500/40 space-y-2.5">
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                    {draftTemplates.map((item, idx) => (
                      <div key={item.id} className="flex items-center gap-1.5">
                        <div className="flex flex-col gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleMoveDraftTemplate(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 text-slate-400 disabled:opacity-20 bg-slate-800 rounded"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveDraftTemplate(idx, 1)}
                            disabled={idx === draftTemplates.length - 1}
                            className="p-1 text-slate-400 disabled:opacity-20 bg-slate-800 rounded"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={item.text}
                          onChange={(e) => handleUpdateDraftText(item.id, e.target.value)}
                          className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-sm text-white focus:border-sky-400 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleDeleteDraftTemplate(item.id)}
                          className="p-2 text-rose-400 bg-rose-950/40 border border-rose-900/50 rounded-lg shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 pt-1 border-t border-slate-800">
                    <input
                      type="text"
                      value={newTplText}
                      onChange={(e) => setNewTplText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddDraftTemplate();
                        }
                      }}
                      placeholder="輸入新的常用廣播句..."
                      className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-emerald-400 outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddDraftTemplate}
                      className="px-3 py-2 bg-sky-500 text-slate-950 font-bold text-xs rounded-lg shrink-0 flex items-center gap-1"
                    >
                      <Plus className="w-4 h-4" /> 新增
                    </button>
                  </div>

                  <div className="flex justify-between items-center pt-1 text-[11px] text-slate-400">
                    <span>提示：輸入兩個空格（  ）可自動定位游標</span>
                    <button
                      type="button"
                      onClick={handleResetDefaultTemplates}
                      className="text-amber-400/90 underline"
                    >
                      恢復預設
                    </button>
                  </div>
                </div>
              )}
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

            {/* 選擇「有聲廣播（文字＋語音）」或「無聲廣播（純文字）」 */}
            <div className="bg-slate-950/80 p-2.5 rounded-xl border border-slate-800">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setWithSound(true)}
                  className={`py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border transition ${
                    withSound
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  <Volume2 className="w-4 h-4" /> 有聲（文字＋語音）
                </button>
                <button
                  type="button"
                  onClick={() => setWithSound(false)}
                  className={`py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border transition ${
                    !withSound
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  <VolumeX className="w-4 h-4" /> 無聲（純文字彈窗）
                </button>
              </div>
            </div>

            {/* 選擇「立即發送」或「預約今日時間」 */}
            <div className="bg-slate-950/80 p-3 rounded-xl border border-slate-800 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSendMode('now')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border transition ${
                    sendMode === 'now'
                      ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" /> 立即發送
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSendMode('delay');
                    setDelayTime(getDefaultDelayTime());
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border transition ${
                    sendMode === 'delay'
                      ? 'bg-purple-500/20 border-purple-400 text-purple-300'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  <CalendarClock className="w-3.5 h-3.5" /> 預約今日時間
                </button>
              </div>

              {sendMode === 'delay' && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-purple-300">今日指定幾點幾分執行：</span>
                  <input
                    type="time"
                    value={delayTime}
                    onChange={(e) => setDelayTime(e.target.value)}
                    className="bg-slate-900 border border-purple-500/50 rounded-lg px-3 py-1.5 text-base font-mono text-white outline-none"
                  />
                </div>
              )}
            </div>

            {/* 停留秒數 + 送出按鈕 */}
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
                className={`flex-1 font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 text-base shadow-lg transition disabled:opacity-50 ${
                  sendMode === 'delay'
                    ? 'bg-purple-500 active:bg-purple-400 text-white'
                    : 'bg-sky-500 active:bg-sky-400 text-slate-950'
                }`}
              >
                {sendMode === 'delay' ? (
                  <>
                    <CalendarClock className="w-5 h-5" />
                    {sending ? '預約中...' : `預約 ${delayTime} (${withSound ? '有聲' : '無聲'})`}
                  </>
                ) : (
                  <>
                    <Send className="w-5 h-5" />
                    {sending ? '傳送中...' : `立即廣播 (${withSound ? '有聲' : '無聲'})`}
                  </>
                )}
              </button>
            </div>
          </form>

          {/* 待執行的單次預約清單 */}
          {pendingDelayed.length > 0 && (
            <div className="bg-purple-950/20 border border-purple-500/30 p-3.5 rounded-2xl">
              <h3 className="text-xs font-bold text-purple-300 mb-2 flex items-center gap-1.5">
                <CalendarClock className="w-4 h-4" /> 待執行預約（可關閉網頁，時間到自動執行）
              </h3>
              <div className="space-y-2">
                {pendingDelayed.map((item) => (
                  <div
                    key={item.id}
                    className="bg-slate-900/90 border border-purple-500/30 px-3.5 py-2.5 rounded-xl flex justify-between items-center gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-purple-400 font-mono font-bold text-base">
                          {item.triggerTimeStr}
                        </span>
                        <span className={`text-[11px] px-2 py-0.5 rounded font-medium ${
                          item.withSound === false
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}>
                          {item.withSound === false ? '無聲純文字' : '有聲廣播'}
                        </span>
                      </div>
                      <p className="text-slate-200 text-sm mt-0.5 truncate">{item.text}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCancelDelayed(item.id)}
                      className="p-2 text-rose-400 active:bg-rose-950/60 rounded-lg border border-rose-900/40 shrink-0"
                      title="取消預約"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 最近廣播歷史紀錄 */}
          <div>
            <h3 className="text-xs font-semibold text-slate-400 mb-2 px-1">
              最近已執行廣播（點擊右側圖示可再次帶入）
            </h3>
            <div className="space-y-2">
              {pastHistory.map((item) => (
                <div
                  key={item.id}
                  className="bg-slate-900/70 border border-slate-800/90 px-3.5 py-2.5 rounded-xl flex justify-between items-center gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-slate-200 text-sm truncate">{item.text}</p>
                    <span className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                      <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                      <span>
                        {item.type === 'delayed' ? `預約 ${item.triggerTimeStr} 已到點` : (
                          new Date(item.createdAt).toLocaleTimeString('zh-TW', {
                            hour: '2-digit',
                            minute: '2-digit'
                          })
                        )}
                      </span>
                      <span className={item.withSound === false ? 'text-amber-400/80' : 'text-emerald-400/80'}>
                        • {item.withSound === false ? '無聲' : '有聲'}
                      </span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setText(item.text);
                      setWithSound(item.withSound !== false);
                    }}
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
                <label className="text-xs text-slate-400 mb-1 block">每天固定時間</label>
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

            {/* 每日排程聲音模式選擇 */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSchedWithSound(true)}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border transition ${
                  schedWithSound
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" /> 有聲（文字＋語音）
              </button>
              <button
                type="button"
                onClick={() => setSchedWithSound(false)}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border transition ${
                  !schedWithSound
                    ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                <VolumeX className="w-3.5 h-3.5" /> 無聲（純文字）
              </button>
            </div>

            <div>
              <label className="text-xs text-slate-400 mb-1 block">每日固定提醒內容</label>
              <textarea
                rows={2}
                value={schedText}
                onChange={(e) => setSchedText(e.target.value)}
                placeholder="例如：開始做掃地工作。"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-base text-white focus:border-amber-400 outline-none"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {templates.map((tpl, i) => (
                  <button
                    type="button"
                    key={tpl.id || i}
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
              <Plus className="w-5 h-5" /> {savingSched ? '儲存中...' : '新增每日固定排程'}
            </button>
          </form>

          <div>
            <h3 className="text-xs font-semibold text-slate-400 mb-2 px-1">
              教室儀表板每日重複執行清單
            </h3>
            {schedules.length === 0 ? (
              <div className="text-center text-slate-500 text-sm py-8 bg-slate-900/40 rounded-2xl border border-dashed border-slate-800">
                目前尚無每日固定排程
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
                        <span className={`text-[11px] px-2 py-0.5 rounded font-medium ${
                          item.withSound === false
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}>
                          {item.withSound === false ? '無聲' : '有聲'}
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