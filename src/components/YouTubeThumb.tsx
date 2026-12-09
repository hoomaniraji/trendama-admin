import { useEffect, useState } from 'react';
import { Play, VideoOff } from 'lucide-react';

interface YouTubeThumbProps {
  videoId: string;
  title: string;
  compact?: boolean;
  allowEmbed?: boolean;
}

export function YouTubeThumb({ videoId, title, compact = false, allowEmbed = true }: YouTubeThumbProps) {
  const cleanId = videoId.trim();
  const isValid = /^[A-Za-z0-9_-]{11}$/.test(cleanId);
  const [srcLevel, setSrcLevel] = useState<'maxres' | 'hq' | 'broken'>('maxres');
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    setSrcLevel('maxres');
    setPlaying(false);
  }, [cleanId]);

  if (!isValid) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 border border-slate-200 rounded-lg text-slate-500 ${
          compact ? 'w-24 h-14 text-[11px]' : 'w-full aspect-video text-xs gap-1.5'
        }`}
      >
        <VideoOff className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
        {!compact && <span>Enter an 11-character YouTube Video ID or URL</span>}
      </div>
    );
  }

  if (playing && allowEmbed) {
    return (
      <div className="w-full aspect-video rounded-lg overflow-hidden bg-slate-950 border border-slate-200">
        <iframe
          className="w-full h-full border-0"
          src={`https://www.youtube.com/embed/${encodeURIComponent(cleanId)}?autoplay=1&rel=0`}
          title={`YouTube preview: ${title || cleanId}`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }

  const imgSrc =
    srcLevel === 'maxres'
      ? `https://i.ytimg.com/vi/${encodeURIComponent(cleanId)}/maxresdefault.jpg`
      : `https://i.ytimg.com/vi/${encodeURIComponent(cleanId)}/hqdefault.jpg`;

  return (
    <div
      className={`relative overflow-hidden rounded-lg bg-slate-900 border border-slate-200 ${
        compact ? 'w-24 h-14 shrink-0' : 'w-full aspect-video'
      }`}
    >
      {srcLevel === 'broken' ? (
        <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-500 text-xs gap-1">
          <VideoOff className="w-4 h-4" />
          {!compact && <span>Thumbnail unavailable ({cleanId})</span>}
        </div>
      ) : (
        <img
          src={imgSrc}
          alt={title ? `Video thumbnail for ${title}` : `YouTube thumbnail ${cleanId}`}
          referrerPolicy="no-referrer"
          onError={() => {
            if (srcLevel === 'maxres') setSrcLevel('hq');
            else setSrcLevel('broken');
          }}
          className="w-full h-full object-cover"
        />
      )}

      {allowEmbed && (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          aria-label={`Play YouTube preview for ${title || cleanId}`}
          className="absolute inset-0 flex items-center justify-center bg-slate-950/25 hover:bg-slate-950/40 transition-colors cursor-pointer"
        >
          <span
            className={`flex items-center justify-center rounded-full bg-slate-950/80 text-white ${
              compact ? 'w-7 h-7' : 'w-12 h-12'
            }`}
          >
            <Play className={compact ? 'w-3.5 h-3.5 fill-current' : 'w-5 h-5 fill-current'} />
          </span>
        </button>
      )}
    </div>
  );
}
