import React from 'react';
import {
  Brain,
  Users,
  Sparkles,
  Film,
  Wifi,
  Dices,
  LayoutGrid,
} from 'lucide-react';
import { AppSettings, GameId, PlayableGameId } from '../types';

interface HomeHubProps {
  settings: AppSettings;
  totalTriviaCount: number;
  totalFamilyCount: number;
  totalMoviesCount: number;
  onSelectGame: (game: GameId) => void;
}

interface HubTile {
  id: GameId;
  title: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
  iconBgClass: string;
  playableId?: PlayableGameId;
  fullRow?: boolean;
}

export const HomeHub: React.FC<HomeHubProps> = ({
  settings,
  totalTriviaCount,
  totalFamilyCount,
  totalMoviesCount,
  onSelectGame,
}) => {
  const tiles: HubTile[] = [
    {
      id: 'ludo',
      playableId: 'ludo',
      title: 'لودو الأصلية',
      subtitle: 'من 2 لـ 10 لاعبين · نرد 3D',
      icon: Dices,
      iconBgClass: 'bg-teal-600 text-white',
    },
    {
      id: 'domino',
      playableId: 'domino',
      title: 'الدومينو الأصلية',
      subtitle: 'عادي وأمريكي · 2-10 لاعبين',
      icon: LayoutGrid,
      iconBgClass: 'bg-stone-800 text-amber-300',
    },
    {
      id: 'family',
      playableId: 'family',
      title: 'العب مع عيلتك',
      subtitle: `${totalFamilyCount} سؤال · حتى 10 لاعبين`,
      icon: Users,
      iconBgClass: 'bg-indigo-600 text-white',
    },
    {
      id: 'trivia',
      playableId: 'trivia',
      title: 'معلومات عامة',
      subtitle: `${totalTriviaCount} سؤال · حتى 10 لاعبين`,
      icon: Brain,
      iconBgClass: 'bg-emerald-600 text-white',
    },
    {
      id: 'bus',
      playableId: 'bus',
      title: 'أتوبيس كومبليت',
      subtitle: '28 حرف · حتى 10 لاعبين',
      icon: Sparkles,
      iconBgClass: 'bg-amber-500 text-slate-950',
    },
    {
      id: 'movies',
      playableId: 'movies',
      title: 'اعرف الفيلم',
      subtitle: `${totalMoviesCount} فيلم بالصورة والإيموجي`,
      icon: Film,
      iconBgClass: 'bg-rose-600 text-white',
    },
    {
      id: 'online',
      title: 'غرفة أونلاين مع العيلة',
      subtitle: 'أنشئ غرفة بالكود وشاركها حتى 10 لاعبين',
      icon: Wifi,
      iconBgClass: 'bg-sky-600 text-white',
      fullRow: true,
    },
  ];

  return (
    <div className="min-h-[calc(100dvh-3.5rem)] w-full flex flex-col items-center justify-center px-4 py-6">
      <div className="w-full max-w-2xl mx-auto flex flex-col items-center gap-5 sm:gap-6">
        <div className="text-center space-y-1.5">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white drop-shadow-sm">
            العب مع عيلتك
          </h1>
          <p className="text-xs sm:text-sm text-slate-200 font-medium">
            اختر اللعبة وابدأ اللعب فوراً أو افتح غرفة أونلاين بالكود
          </p>
        </div>

        {settings.announcement && (
          <div className="w-full bg-amber-400/95 text-slate-950 rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-bold text-center shadow-md">
            {settings.announcement}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 sm:gap-4 w-full">
          {tiles.map((tile) => {
            const Icon = tile.icon;
            const disabled = tile.playableId ? !settings.enabledGames[tile.playableId] : false;
            const spanClass = tile.fullRow ? 'col-span-2 sm:col-span-3' : 'col-span-1';

            return (
              <button
                key={tile.id}
                type="button"
                disabled={disabled}
                onClick={() => onSelectGame(tile.id)}
                className={`${spanClass} group ${
                  tile.fullRow ? 'min-h-[96px] sm:min-h-[104px] flex-row gap-4' : 'min-h-[122px] sm:min-h-[138px] flex-col gap-2.5'
                } rounded-2xl bg-white/95 hover:bg-white border border-white/60 shadow-lg hover:shadow-xl p-4 sm:p-5 flex items-center justify-center text-center transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.97] disabled:opacity-55 disabled:cursor-not-allowed disabled:hover:translate-y-0`}
              >
                <div
                  className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shadow-sm transition-transform group-hover:scale-105 shrink-0 ${
                    disabled ? 'bg-slate-300 text-slate-600' : tile.iconBgClass
                  }`}
                >
                  <Icon className="w-6 h-6 sm:w-7 sm:h-7" />
                </div>
                <div className={tile.fullRow ? 'text-right space-y-0.5' : 'space-y-0.5'}>
                  <p className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight">
                    {tile.title}
                  </p>
                  <p className="text-[11px] sm:text-xs font-semibold text-slate-500 tabular-nums">
                    {disabled ? 'متوقفة مؤقتاً' : tile.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
