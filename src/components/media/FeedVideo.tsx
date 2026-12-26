import React, { memo, useState } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import Video from 'react-native-video';
import { FotpuImage, normalizeImageUri } from '../common/FotpuImage';
import { formatDuration } from '@/services/media/mediaRules';
import { PlayIcon, VolumeIcon } from '../common/Icons';
import { FullscreenVideo } from './FullscreenVideo';

interface FeedVideoProps {
  uri: string;
  posterUri?: string | null;
  placeholderColor?: string | null;
  durationSeconds?: number | null;
  /** Sadece ekranda görünen kart oynatılır (pil ve veri tasarrufu) */
  isActive: boolean;
}

/**
 * Feed videosu:
 * - Sunucu MP4'ü "faststart" ile kaydettiği için ilk kare dosyanın tamamı inmeden başlar.
 * - Kapak görseli anında gösterilir, video hazır olunca üstüne geçer (siyah ekran yok).
 * - Küçük tampon ayarları: hızlı başlama için 1.5 sn tampon yeterli.
 * - Varsayılan sessiz; ses düğmesi sesi açar/kapatır, videoya dokunmak tam ekran açar.
 */
export const FeedVideo = memo<FeedVideoProps>(({ uri, posterUri, placeholderColor, durationSeconds, isActive }) => {
  const [muted, setMuted] = useState(true);
  const [ready, setReady] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [failed, setFailed] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const source = normalizeImageUri(uri);

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: placeholderColor || '#1A1D21' }]}>
      {/* Kapak: video hazır olana kadar */}
      {!ready || failed ? (
        <FotpuImage uri={posterUri} placeholderColor={placeholderColor} style={StyleSheet.absoluteFill} priority="high" />
      ) : null}

      {source && !failed ? (
        <Video
          source={{ uri: source }}
          style={[StyleSheet.absoluteFill, !ready && styles.hidden]}
          resizeMode="cover"
          repeat
          muted={muted}
          paused={!isActive || fullscreen}
          playInBackground={false}
          playWhenInactive={false}
          ignoreSilentSwitch="obey"
          bufferConfig={{
            minBufferMs: 1500,
            maxBufferMs: 15000,
            bufferForPlaybackMs: 500,
            bufferForPlaybackAfterRebufferMs: 1000,
          }}
          onReadyForDisplay={() => setReady(true)}
          onBuffer={({ isBuffering }) => setBuffering(isBuffering)}
          onError={() => setFailed(true)}
        />
      ) : null}

      <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setFullscreen(true)} />

      {isActive && buffering ? (
        <View style={styles.center} pointerEvents="none">
          <ActivityIndicator color="#FFFFFF" />
        </View>
      ) : null}

      <View style={styles.badges} pointerEvents="box-none">
        {durationSeconds ? (
          <View style={styles.badge} pointerEvents="none">
            <PlayIcon size={10} />
            <Text style={styles.badgeText}>{formatDuration(durationSeconds)}</Text>
          </View>
        ) : null}
        <TouchableOpacity activeOpacity={0.7} hitSlop={10} onPress={() => setMuted((m) => !m)} style={styles.badge}>
          <VolumeIcon size={14} muted={muted} />
        </TouchableOpacity>
      </View>

      {source ? <FullscreenVideo visible={fullscreen} uri={source} onClose={() => setFullscreen(false)} /> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  hidden: { opacity: 0 },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  badges: { position: 'absolute', right: 12, bottom: 12, flexDirection: 'row', gap: 6 },
  badgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 24,
    backgroundColor: 'rgba(20,22,26,0.7)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    overflow: 'hidden',
  },
});
