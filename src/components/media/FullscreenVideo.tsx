import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StatusBar, StyleSheet, View } from 'react-native';
import Video from 'react-native-video';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { normalizeImageUri } from '../common/FotpuImage';
import { PlayIcon, VolumeIcon } from '../common/Icons';
import { i18n } from '@/localization/i18n';

interface FullscreenVideoProps {
  visible: boolean;
  uri: string;
  onClose: () => void;
}

/**
 * Tam ekran video: siyah zemin, video kırpılmadan sığdırılır, sesli başlar.
 * Dokununca durur/devam eder; altta ilerleme çubuğu, üstte kapat ve ses düğmesi.
 */
export const FullscreenVideo: React.FC<FullscreenVideoProps> = ({ visible, uri, onClose }) => {
  const insets = useSafeAreaInsets();
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (visible) {
      setPaused(false);
      setMuted(false);
      setBuffering(true);
      setProgress(0);
    }
  }, [visible]);

  if (!visible) return null;

  return (
    <Modal visible transparent={false} animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        <StatusBar barStyle="light-content" backgroundColor="#000000" />
        {/* Android'de video yüzeyi diğer görünümlerin üstüne çizilir; düğmelerle çakışmasın diye video alanı aralarına sığdırılır */}
        <Video
          source={{ uri: normalizeImageUri(uri) || uri }}
          style={[styles.video, { top: insets.top + 64, bottom: insets.bottom + 48 }]}
          resizeMode="contain"
          repeat
          paused={paused}
          muted={muted}
          playInBackground={false}
          ignoreSilentSwitch="ignore"
          progressUpdateInterval={250}
          onBuffer={({ isBuffering }) => setBuffering(isBuffering)}
          onReadyForDisplay={() => setBuffering(false)}
          onProgress={({ currentTime, seekableDuration }) =>
            setProgress(seekableDuration > 0 ? Math.min(1, currentTime / seekableDuration) : 0)
          }
        />

        <Pressable style={StyleSheet.absoluteFill} onPress={() => setPaused((p) => !p)} />

        {buffering && !paused ? (
          <View style={styles.center} pointerEvents="none">
            <ActivityIndicator color="#FFFFFF" size="large" />
          </View>
        ) : null}

        {paused ? (
          <View style={styles.center} pointerEvents="none">
            <View style={styles.playCircle}>
              <PlayIcon size={26} />
            </View>
          </View>
        ) : null}

        <View style={[styles.topBar, { top: insets.top + 8 }]}>
          <Pressable onPress={onClose} hitSlop={10} style={styles.roundBtn} accessibilityLabel={i18n.t('common.close')}>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
              <Path d="M18 6L6 18M6 6l12 12" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" />
            </Svg>
          </Pressable>
          <Pressable onPress={() => setMuted((m) => !m)} hitSlop={10} style={styles.roundBtn}>
            <VolumeIcon size={20} muted={muted} />
          </Pressable>
        </View>

        <View style={[styles.progressTrack, { bottom: insets.bottom + 24 }]} pointerEvents="none">
          <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  video: { position: 'absolute', left: 0, right: 0 },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  playCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 4,
  },
  topBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  roundBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    position: 'absolute',
    left: 20,
    right: 20,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.25)',
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: '#FFFFFF' },
});
