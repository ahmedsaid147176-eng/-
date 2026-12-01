import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Plus,
  Trash2,
  LogOut,
  Users,
  Settings,
  Database,
  Search,
  CheckCircle2,
  XCircle,
  Music,
  Upload,
  ImagePlus,
} from 'lucide-react';
import {
  AppContentPayload,
  AppSettings,
  PlayableGameId,
} from '../types';

interface AdminPanelProps {
  content: AppContentPayload;
  onContentUpdated: () => Promise<void>;
  onBackHome: () => void;
}

interface AdminStatusResponse {
  configuredByEnv: boolean;
  claimed: boolean;
  authenticated: boolean;
}

interface ActiveRoomSummary {
  code: string;
  game: PlayableGameId;
  playerCount: number;
  connectedCount: number;
  roundIndex: number;
  phase: string;
  players: { name: string; score: number; isHost: boolean }[];
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  content,
  onContentUpdated,
  onBackHome,
}) => {
  const [status, setStatus] = useState<AdminStatusResponse | null>(null);
  // Bearer token held strictly in React state memory (never localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<'content' | 'rooms' | 'music' | 'settings'>('content');
  const [contentSection, setContentSection] = useState<'family' | 'trivia' | 'movies'>('family');
  const [searchQuery, setSearchQuery] = useState('');

  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>([]);
  const [settingsDraft, setSettingsDraft] = useState<AppSettings>(content.settings);
  const [feedbackMsg, setFeedbackMsg] = useState('');

  // Music states
  const [musicTitle, setMusicTitle] = useState(content.settings.backgroundMusic?.title || '');
  const [musicUrl, setMusicUrl] = useState(content.settings.backgroundMusic?.url || '');
  const [musicEnabled, setMusicEnabled] = useState(
    Boolean(content.settings.backgroundMusic?.enabled)
  );
  const [musicVolume, setMusicVolume] = useState(
    content.settings.backgroundMusic?.volume ?? 0.45
  );
  const [selectedAudioFile, setSelectedAudioFile] = useState<File | null>(null);
  const [musicUploading, setMusicUploading] = useState(false);
  const [musicError, setMusicError] = useState('');

  // Add Forms
  const [newFamQuestion, setNewFamQuestion] = useState('');
  const [newFamFollowUp, setNewFamFollowUp] = useState('');

  const [newTriviaQ, setNewTriviaQ] = useState('');
  const [newTriviaOpts, setNewTriviaOpts] = useState<[string, string, string, string]>(['', '', '', '']);
  const [newTriviaCorrect, setNewTriviaCorrect] = useState<0 | 1 | 2 | 3>(0);
  const [newTriviaExp, setNewTriviaExp] = useState('');

  const [newMovieTitle, setNewMovieTitle] = useState('');
  const [newMovieEmojis, setNewMovieEmojis] = useState('');
  const [newMovieYear, setNewMovieYear] = useState('2024');
  const [newMovieActors, setNewMovieActors] = useState('');
  const [newMovieHint, setNewMovieHint] = useState('');
  const [newMovieImageFile, setNewMovieImageFile] = useState<File | null>(null);
  const [movieUploading, setMovieUploading] = useState(false);

  useEffect(() => {
    setSettingsDraft(content.settings);
    const bg = content.settings.backgroundMusic;
    if (bg) {
      setMusicTitle(bg.title || '');
      setMusicUrl(bg.url || '');
      setMusicEnabled(Boolean(bg.enabled));
      setMusicVolume(typeof bg.volume === 'number' ? bg.volume : 0.45);
    }
  }, [content.settings]);

  const fetchStatus = async () => {
    try {
      const res = await fetch('/api/admin/status', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json();
      setStatus(data);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchOverview = async (authToken: string) => {
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setActiveRooms(data.activeRooms || []);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (token) {
      fetchOverview(token);
    }
  }, [token, activeTab]);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await fetch('/api/admin/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'تعذر تفعيل حساب الإدارة');
        return;
      }
      setToken(data.token);
      setPassword('');
      await fetchStatus();
    } catch {
      setAuthError('حدث خطأ في الاتصال بالخادم');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'بيانات الدخول غير صحيحة');
        return;
      }
      setToken(data.token);
      setPassword('');
    } catch {
      setAuthError('حدث خطأ في الاتصال بالخادم');
    } finally {
      setAuthLoading(false);
    }
  };

  const showTempMsg = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(''), 3000);
  };

  const addFamilyItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const res = await fetch('/api/admin/content/family', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ question: newFamQuestion, followUp: newFamFollowUp }),
    });
    if (res.ok) {
      setNewFamQuestion('');
      setNewFamFollowUp('');
      await onContentUpdated();
      showTempMsg('تمت إضافة السؤال العائلي بنجاح');
    }
  };

  const addTriviaItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const res = await fetch('/api/admin/content/trivia', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        question: newTriviaQ,
        options: newTriviaOpts,
        correctIndex: newTriviaCorrect,
        explanation: newTriviaExp,
      }),
    });
    if (res.ok) {
      setNewTriviaQ('');
      setNewTriviaOpts(['', '', '', '']);
      setNewTriviaExp('');
      await onContentUpdated();
      showTempMsg('تمت إضافة سؤال المعلومات العامة بنجاح');
    }
  };

  const uploadMovieImageFile = async (file: File): Promise<string | null> => {
    if (!token) return null;
    if (file.size > 5 * 1024 * 1024) {
      showTempMsg('حجم الصورة يجب أن يكون أقل من 5 ميجابايت');
      return null;
    }
    const res = await fetch('/api/admin/movies/image', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': file.type || 'image/jpeg',
      },
      body: file,
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.imageUrl || null;
  };

  const addMovieItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setMovieUploading(true);
    try {
      let uploadedUrl = '';
      if (newMovieImageFile) {
        const resUrl = await uploadMovieImageFile(newMovieImageFile);
        if (resUrl) uploadedUrl = resUrl;
      }
      const res = await fetch('/api/admin/content/movies', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: newMovieTitle,
          emojis: newMovieEmojis || '🎬🎞️',
          imageUrl: uploadedUrl,
          year: Number(newMovieYear) || 2024,
          actors: newMovieActors,
          hint: newMovieHint,
        }),
      });
      if (res.ok) {
        setNewMovieTitle('');
        setNewMovieEmojis('');
        setNewMovieActors('');
        setNewMovieHint('');
        setNewMovieImageFile(null);
        await onContentUpdated();
        showTempMsg('تمت إضافة الفيلم المصري بنجاح');
      }
    } finally {
      setMovieUploading(false);
    }
  };

  const attachImageToMovie = async (movieId: string, file: File) => {
    if (!token) return;
    const uploadedUrl = await uploadMovieImageFile(file);
    if (!uploadedUrl) return;
    const res = await fetch(`/api/admin/content/movies/${encodeURIComponent(movieId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ imageUrl: uploadedUrl }),
    });
    if (res.ok) {
      await onContentUpdated();
      showTempMsg('تم تحديث صورة الفيلم بنجاح');
    }
  };

  const deleteContentItem = async (section: 'family' | 'trivia' | 'movies', id: string) => {
    if (!token) return;
    const res = await fetch(`/api/admin/content/${section}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await onContentUpdated();
      showTempMsg('تم الحذف بنجاح');
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(settingsDraft),
    });
    if (res.ok) {
      await onContentUpdated();
      showTempMsg('تم حفظ إعدادات التطبيق');
    }
  };

  const closeRoom = async (code: string) => {
    if (!token) return;
    const res = await fetch(`/api/admin/rooms/${encodeURIComponent(code)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await fetchOverview(token);
      showTempMsg(`تم إغلاق الغرفة ${code}`);
    }
  };

  const handleUploadMusic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedAudioFile) return;
    setMusicError('');
    if (selectedAudioFile.size > 15 * 1024 * 1024) {
      setMusicError('حجم الملف كبير جداً (الحد الأقصى 15 ميجابايت)');
      return;
    }
    setMusicUploading(true);
    try {
      const titleToUse =
        musicTitle.trim() || selectedAudioFile.name.replace(/\.[^.]+$/, '') || 'أغنية التطبيق';
      const contentType = selectedAudioFile.type || 'audio/mpeg';
      const res = await fetch('/api/admin/music/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': contentType,
          'X-Music-Title': encodeURIComponent(titleToUse),
        },
        body: selectedAudioFile,
      });
      const data = await res.json();
      if (!res.ok) {
        setMusicError(data.error || 'تعذر رفع الملف الصوتي');
        return;
      }
      setSelectedAudioFile(null);
      await onContentUpdated();
      showTempMsg('تم رفع الأغنية وتشغيلها على الموقع والتطبيق');
    } catch {
      setMusicError('حدث خطأ أثناء رفع الملف');
    } finally {
      setMusicUploading(false);
    }
  };

  const handleSaveMusicSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setMusicError('');
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        ...settingsDraft,
        backgroundMusic: {
          enabled: musicEnabled,
          title: musicTitle.trim() || 'أغنية التطبيق',
          url: musicUrl.trim(),
          volume: musicVolume,
        },
      }),
    });
    if (res.ok) {
      await onContentUpdated();
      showTempMsg('تم حفظ إعدادات الأغنية بنجاح');
    } else {
      setMusicError('تعذر حفظ إعدادات الأغنية');
    }
  };

  const handleDeleteMusic = async () => {
    if (!token) return;
    const res = await fetch('/api/admin/music', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setMusicTitle('');
      setMusicUrl('');
      setMusicEnabled(false);
      setSelectedAudioFile(null);
      await onContentUpdated();
      showTempMsg('تم حذف الأغنية وإيقافها');
    }
  };

  // Auth Gate
  if (!token) {
    const needsFirstClaim = status && !status.configuredByEnv && !status.claimed;
    return (
      <div className="max-w-md mx-auto">
        <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold text-slate-900">
                  {needsFirstClaim ? 'تفعيل حساب الإدارة' : 'دخول لوحة الإدارة'}
                </h1>
                <p className="text-xs text-slate-500">
                  {needsFirstClaim
                    ? 'إعداد بيانات المالك لأول مرة وتشفيرها على الخادم'
                    : 'تحكم كامل في الأسئلة والألعاب والغرف'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onBackHome}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              رجوع
            </button>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
              {authError}
            </div>
          )}

          <form onSubmit={needsFirstClaim ? handleClaim : handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-slate-900">اسم المستخدم</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                required
                dir="ltr"
                className="w-full min-h-[46px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono focus:bg-white focus:border-slate-900 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-slate-900">كلمة المرور</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                dir="ltr"
                className="w-full min-h-[46px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono focus:bg-white focus:border-slate-900 outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-sm transition-colors"
            >
              {authLoading
                ? 'جاري التحقق...'
                : needsFirstClaim
                  ? 'حفظ وتفعيل لوحة الإدارة'
                  : 'تسجيل الدخول'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Authenticated Dashboard
  const qNorm = searchQuery.trim().toLowerCase();

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="bg-white/95 backdrop-blur-md border border-white/70 shadow-xl rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                لوحة إدارة «العب مع عيلتك»
              </h1>
              <p className="text-xs text-slate-500 tabular-nums">
                معلومات عامة: {content.trivia.length} · العب مع عيلتك: {content.family.length} · أفلام مصرية: {content.movies.length}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackHome}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold hover:bg-slate-200"
            >
              عرض الموقع
            </button>
            <button
              type="button"
              onClick={() => setToken(null)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl text-rose-700 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل خروج</span>
            </button>
          </div>
        </div>

        {feedbackMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            <span>{feedbackMsg}</span>
          </div>
        )}

        {/* Main Admin Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('content')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-2 ${
              activeTab === 'content' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Database className="w-4 h-4" />
            <span>إدارة الأسئلة والأفلام</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rooms')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-2 ${
              activeTab === 'rooms' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>الغرف الأونلاين ({activeRooms.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('music')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-2 ${
              activeTab === 'music' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Music className="w-4 h-4" />
            <span>أغنية الخلفية</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-2 ${
              activeTab === 'settings' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>التحكم بالتطبيق</span>
          </button>
        </div>

        {/* CONTENT MANAGEMENT TAB */}
        {activeTab === 'content' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setContentSection('family')}
                  className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold ${
                    contentSection === 'family' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  العب مع عيلتك ({content.family.length})
                </button>
                <button
                  type="button"
                  onClick={() => setContentSection('trivia')}
                  className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold ${
                    contentSection === 'trivia' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  معلومات عامة ({content.trivia.length})
                </button>
                <button
                  type="button"
                  onClick={() => setContentSection('movies')}
                  className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold ${
                    contentSection === 'movies' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  أفلام مصرية ({content.movies.length})
                </button>
              </div>

              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث داخل القائمة..."
                  className="w-full min-h-[40px] pr-9 pl-3 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white outline-none"
                />
              </div>
            </div>

            {/* Add Form per section */}
            {contentSection === 'family' && (
              <form onSubmit={addFamilyItem} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Plus className="w-4 h-4" />
                  <span>إضافة سؤال جديد للعبة العب مع عيلتك</span>
                </p>
                <input
                  type="text"
                  value={newFamQuestion}
                  onChange={(e) => setNewFamQuestion(e.target.value)}
                  placeholder="نص السؤال..."
                  required
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm outline-none"
                />
                <input
                  type="text"
                  value={newFamFollowUp}
                  onChange={(e) => setNewFamFollowUp(e.target.value)}
                  placeholder="سؤال متابعة اختياري..."
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-5 rounded-xl bg-indigo-700 text-white text-xs font-bold"
                >
                  حفظ ونشر السؤال
                </button>
              </form>
            )}

            {contentSection === 'trivia' && (
              <form onSubmit={addTriviaItem} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Plus className="w-4 h-4" />
                  <span>إضافة سؤال معلومات عامة</span>
                </p>
                <input
                  type="text"
                  value={newTriviaQ}
                  onChange={(e) => setNewTriviaQ(e.target.value)}
                  placeholder="السؤال..."
                  required
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm outline-none"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="correctIdx"
                        checked={newTriviaCorrect === i}
                        onChange={() => setNewTriviaCorrect(i as 0 | 1 | 2 | 3)}
                      />
                      <input
                        type="text"
                        value={newTriviaOpts[i]}
                        onChange={(e) => {
                          const copy = [...newTriviaOpts] as [string, string, string, string];
                          copy[i] = e.target.value;
                          setNewTriviaOpts(copy);
                        }}
                        placeholder={`الاختيار ${i + 1}`}
                        required
                        className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs outline-none"
                      />
                    </div>
                  ))}
                </div>
                <input
                  type="text"
                  value={newTriviaExp}
                  onChange={(e) => setNewTriviaExp(e.target.value)}
                  placeholder="توضيح الإجابة..."
                  className="w-full min-h-[40px] px-3.5 rounded-xl border border-slate-200 bg-white text-xs outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-5 rounded-xl bg-emerald-700 text-white text-xs font-bold"
                >
                  حفظ ونشر السؤال
                </button>
              </form>
            )}

            {contentSection === 'movies' && (
              <form onSubmit={addMovieItem} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Plus className="w-4 h-4" />
                  <span>إضافة فيلم مصري بالصورة والإيموجي</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={newMovieTitle}
                    onChange={(e) => setNewMovieTitle(e.target.value)}
                    placeholder="اسم الفيلم..."
                    required
                    className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm outline-none"
                  />
                  <input
                    type="text"
                    value={newMovieEmojis}
                    onChange={(e) => setNewMovieEmojis(e.target.value)}
                    placeholder="الإيموجي (مثال: 🚕💍😂)"
                    className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm outline-none"
                  />
                  <input
                    type="number"
                    value={newMovieYear}
                    onChange={(e) => setNewMovieYear(e.target.value)}
                    placeholder="سنة الإنتاج"
                    className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newMovieActors}
                    onChange={(e) => setNewMovieActors(e.target.value)}
                    placeholder="الأبطال..."
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs outline-none"
                  />
                  <input
                    type="text"
                    value={newMovieHint}
                    onChange={(e) => setNewMovieHint(e.target.value)}
                    placeholder="تلميح القصة..."
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    صورة لقطة من الفيلم (اختياري — JPG / PNG / WEBP):
                  </label>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setNewMovieImageFile(e.target.files?.[0] || null)}
                    className="block w-full text-xs text-slate-600 file:ml-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-slate-900 file:text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={movieUploading}
                  className="min-h-[40px] px-5 rounded-xl bg-rose-700 disabled:opacity-50 text-white text-xs font-bold"
                >
                  {movieUploading ? 'جاري الحفظ...' : 'حفظ ونشر الفيلم'}
                </button>
              </form>
            )}

            {/* List */}
            <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto border border-slate-200 rounded-xl">
              {contentSection === 'family' &&
                content.family
                  .filter((f) => !qNorm || f.question.toLowerCase().includes(qNorm))
                  .map((item) => (
                    <div key={item.id} className="p-3.5 flex items-start justify-between gap-3 hover:bg-slate-50">
                      <div className="space-y-0.5">
                        <p className="text-sm font-bold text-slate-900">{item.question}</p>
                        <p className="text-xs text-slate-500">{item.followUp}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteContentItem('family', item.id)}
                        aria-label="حذف"
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}

              {contentSection === 'trivia' &&
                content.trivia
                  .filter((t) => !qNorm || t.question.toLowerCase().includes(qNorm))
                  .map((item) => (
                    <div key={item.id} className="p-3.5 flex items-start justify-between gap-3 hover:bg-slate-50">
                      <div className="space-y-0.5">
                        <p className="text-sm font-bold text-slate-900">{item.question}</p>
                        <p className="text-xs text-emerald-700 font-semibold">
                          الإجابة: {item.options[item.correctIndex]}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteContentItem('trivia', item.id)}
                        aria-label="حذف"
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}

              {contentSection === 'movies' &&
                content.movies
                  .filter((m) => !qNorm || m.title.toLowerCase().includes(qNorm))
                  .map((item) => (
                    <div key={item.id} className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50">
                      <div className="flex items-center gap-3 min-w-0">
                        {item.imageUrl && (
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            className="w-14 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                        )}
                        <div className="space-y-0.5 truncate">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {item.emojis} — {item.title} ({item.year})
                          </p>
                          <p className="text-xs text-slate-500 truncate">{item.actors}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <label
                          title="رفع صورة مشهد للفيلم"
                          className="p-2 rounded-lg text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                        >
                          <ImagePlus className="w-4 h-4" />
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) attachImageToMovie(item.id, file);
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => deleteContentItem('movies', item.id)}
                          aria-label="حذف"
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
            </div>
          </div>
        )}

        {/* ACTIVE ROOMS TAB */}
        {activeTab === 'rooms' && (
          <div className="space-y-4">
            {activeRooms.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                لا توجد غرف أونلاين نشطة حالياً.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeRooms.map((room) => (
                  <div
                    key={room.code}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-mono text-lg font-extrabold text-slate-900">
                          غرفة #{room.code}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          اللعبة: {room.game} · متصل: {room.connectedCount}/{room.playerCount} · جولة {room.roundIndex}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => closeRoom(room.code)}
                        className="min-h-[36px] px-3 rounded-lg bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>إغلاق</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs text-slate-700">
                      {room.players.map((p, i) => (
                        <span key={i} className="bg-white border border-slate-200 px-2 py-1 rounded-lg">
                          {p.name} ({p.score})
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SETTINGS TAB */}
        {activeTab === 'settings' && (
          <form onSubmit={saveSettings} className="space-y-5 max-w-xl">
            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-slate-900">
                رسالة إعلان أعلى الموقع والتطبيق (اختياري)
              </label>
              <input
                type="text"
                value={settingsDraft.announcement}
                onChange={(e) =>
                  setSettingsDraft((prev) => ({ ...prev, announcement: e.target.value }))
                }
                placeholder="مثال: جمعة مباركة! تم إضافة 100 سؤال جديد في كل الألعاب"
                maxLength={200}
                className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white outline-none"
              />
            </div>

            <div className="space-y-2.5">
              <label className="block text-sm font-bold text-slate-900">
                تفعيل أو إيقاف الألعاب في التطبيق
              </label>
              <div className="space-y-2">
                {(
                  [
                    { id: 'ludo', label: 'لودو الأصلية (نرد 3D)' },
                    { id: 'domino', label: 'الدومينو الأصلية (عادي وأمريكي)' },
                    { id: 'trivia', label: 'بنك المعلومات العامة' },
                    { id: 'family', label: 'العب مع عيلتك' },
                    { id: 'bus', label: 'أتوبيس كومبليت' },
                    { id: 'movies', label: 'اعرف الفيلم المصري بالإيموجي' },
                  ] as { id: PlayableGameId; label: string }[]
                ).map((g) => (
                  <label
                    key={g.id}
                    className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer"
                  >
                    <span className="text-sm font-bold text-slate-900">{g.label}</span>
                    <input
                      type="checkbox"
                      checked={settingsDraft.enabledGames[g.id]}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          enabledGames: {
                            ...prev.enabledGames,
                            [g.id]: e.target.checked,
                          },
                        }))
                      }
                      className="w-5 h-5 accent-emerald-700"
                    />
                  </label>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="min-h-[46px] px-7 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold"
            >
              حفظ الإعدادات وتطبيقها فوراً
            </button>
          </form>
        )}

        {/* MUSIC TAB */}
        {activeTab === 'music' && (
          <div className="space-y-6 max-w-2xl">
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-950 space-y-1">
              <p className="font-bold">تشغيل أغنية تلقائياً مع فتح الموقع والتطبيق</p>
              <p className="text-amber-900">
                ارفع ملف أغنية من جهازك (MP3 / M4A / WAV) أو أضف رابطاً مباشراً، وستعمل الأغنية لجميع الزوار تلقائياً مع زر تحكم بالصوت.
              </p>
            </div>

            {musicError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
                {musicError}
              </div>
            )}

            {/* Active Song Preview */}
            {content.settings.backgroundMusic?.url && (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-slate-500">الأغنية المفعلة حالياً</p>
                    <p className="text-sm font-extrabold text-slate-900">
                      {content.settings.backgroundMusic.title || 'أغنية التطبيق'}{' '}
                      ({content.settings.backgroundMusic.enabled ? 'شغالة تلقائياً' : 'متوقفة'})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDeleteMusic}
                    className="min-h-[38px] px-3.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف الأغنية</span>
                  </button>
                </div>
                <audio
                  controls
                  src={content.settings.backgroundMusic.url}
                  className="w-full h-10"
                />
              </div>
            )}

            {/* Upload MP3 / M4A from Device */}
            <form
              onSubmit={handleUploadMusic}
              className="p-5 rounded-xl border border-slate-200 bg-white space-y-4"
            >
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Upload className="w-4 h-4 text-emerald-700" />
                <span>رفع أغنية من الموبايل أو الكمبيوتر</span>
              </h2>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">اسم الأغنية (اختياري)</label>
                <input
                  type="text"
                  value={musicTitle}
                  onChange={(e) => setMusicTitle(e.target.value)}
                  placeholder="مثال: أغنية لمة العيلة"
                  maxLength={80}
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none focus:bg-white focus:border-emerald-700"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  اختر الملف الصوتي (MP3, M4A, WAV, OGG — بحد أقصى 15 ميجا)
                </label>
                <input
                  type="file"
                  accept="audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,audio/wav,audio/ogg,audio/webm,.mp3,.m4a,.wav,.ogg"
                  onChange={(e) => setSelectedAudioFile(e.target.files?.[0] || null)}
                  className="block w-full text-xs text-slate-600 file:ml-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-slate-900 file:text-white hover:file:bg-slate-800"
                />
              </div>

              <button
                type="submit"
                disabled={!selectedAudioFile || musicUploading}
                className="min-h-[44px] px-6 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 text-white text-sm font-bold inline-flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                <span>{musicUploading ? 'جاري الرفع...' : 'رفع وتشغيل الأغنية'}</span>
              </button>
            </form>

            {/* Or Direct Audio Link + Volume/Autoplay Control */}
            <form
              onSubmit={handleSaveMusicSettings}
              className="p-5 rounded-xl border border-slate-200 bg-slate-50 space-y-4"
            >
              <h2 className="text-base font-extrabold text-slate-900">
                أو تعديل الرابط ومستوى الصوت والتشغيل التلقائي
              </h2>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">رابط ملف الصوت المباشر</label>
                <input
                  type="text"
                  dir="ltr"
                  value={musicUrl}
                  onChange={(e) => setMusicUrl(e.target.value)}
                  placeholder="https://example.com/song.mp3"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-mono outline-none focus:border-slate-900"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 tabular-nums">
                  مستوى الصوت الافتراضي: {Math.round(musicVolume * 100)}%
                </label>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={musicVolume}
                  onChange={(e) => setMusicVolume(Number(e.target.value))}
                  className="w-full accent-emerald-700"
                />
              </div>

              <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-white cursor-pointer">
                <span className="text-sm font-bold text-slate-900">
                  تشغيل الأغنية تلقائياً عند فتح الموقع والتطبيق
                </span>
                <input
                  type="checkbox"
                  checked={musicEnabled}
                  onChange={(e) => setMusicEnabled(e.target.checked)}
                  className="w-5 h-5 accent-emerald-700"
                />
              </label>

              <button
                type="submit"
                className="min-h-[44px] px-6 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold"
              >
                حفظ إعدادات الأغنية
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
