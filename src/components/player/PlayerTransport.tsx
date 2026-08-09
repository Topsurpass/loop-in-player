import { memo } from 'react';
import { View } from 'react-native';

import type { LoopRegion } from '../../types';
import { useProgress } from '../../hooks/useProgress';
import { Scrubber } from './Scrubber';
import { WaveformView } from './WaveformView';

export interface PlayerTransportProps {
  peaks: number[];
  /** Library duration, used until the engine reports its own. */
  fallbackDuration: number;
  region: LoopRegion | null;
  onSeek: (seconds: number) => void;
  onChangeRegion: (region: LoopRegion) => void;
}

/**
 * The only part of the player screen that follows the playhead.
 *
 * This exists to contain a re-render. The progress store updates ten times a
 * second, and subscribing to it from the player screen meant every tick rebuilt
 * the whole screen: five transport icons, six speed chips, the loop panel, the
 * artwork, the gradients. Profiling that showed 22% of the time in
 * `createElement` alone, and the screen ran at about 4fps while playing.
 *
 * Subscribing here instead means a tick re-renders the scrubber and the
 * waveform and nothing else. It is the same pattern the mini player already
 * used, which is why the library screen always stayed at 60fps while playing.
 */
export const PlayerTransport = memo(function PlayerTransport({
  peaks,
  fallbackDuration,
  region,
  onSeek,
  onChangeRegion,
}: PlayerTransportProps) {
  const { position, duration } = useProgress();
  const effectiveDuration = duration > 0 ? duration : fallbackDuration;

  return (
    <>
      <Scrubber
        position={position}
        duration={effectiveDuration}
        region={region}
        onSeek={onSeek}
      />

      <View className="mb-5 mt-3">
        <WaveformView
          peaks={peaks}
          position={position}
          duration={effectiveDuration}
          region={region}
          onSeek={onSeek}
          onChangeRegion={onChangeRegion}
        />
      </View>
    </>
  );
});
