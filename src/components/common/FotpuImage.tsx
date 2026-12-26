import React, { useEffect, useState } from 'react';
import { StyleSheet, View, Platform, StyleProp, ViewStyle, ImageStyle } from 'react-native';
import FastImage, { Priority, ResizeMode } from 'react-native-fast-image';
import { AppColors } from '@/theme/colors';

interface FotpuImageProps {
  uri?: string | null;
  style?: StyleProp<ViewStyle | ImageStyle>;
  /** Görsel inene kadar gösterilecek renk (sunucunun hesapladığı baskın renk) */
  placeholderColor?: string | null;
  priority?: 'low' | 'normal' | 'high';
  resizeMode?: 'cover' | 'contain' | 'center' | 'stretch';
  /** Eski API uyumluluğu */
  containerClassName?: string;
  onLoad?: () => void;
  onError?: () => void;
}

/** Emülatörde localhost adresleri Android için 10.0.2.2'ye çevrilir. */
export const normalizeImageUri = (uri?: string | null): string | undefined => {
  if (!uri) return undefined;
  if (Platform.OS === 'android') {
    return uri
      .replace('http://localhost:5041', 'http://10.0.2.2:5041')
      .replace('http://api:8080', 'http://10.0.2.2:5041')
      .replace('http://127.0.0.1:5041', 'http://10.0.2.2:5041');
  }
  return uri;
};

const PRIORITY: Record<string, Priority> = {
  low: FastImage.priority.low,
  normal: FastImage.priority.normal,
  high: FastImage.priority.high,
};

const RESIZE: Record<string, ResizeMode> = {
  cover: FastImage.resizeMode.cover,
  contain: FastImage.resizeMode.contain,
  center: FastImage.resizeMode.center,
  stretch: FastImage.resizeMode.stretch,
};

/**
 * Hızlı görsel bileşeni:
 * - FastImage (Android: Glide, iOS: SDWebImage) ile disk + bellek önbelleği. Aynı görsel ikinci kez ağdan inmez.
 * - Sunucu dosyaları 1 yıl "immutable" önbellek başlığıyla verir, FastImage bunu kullanır.
 * - İnene kadar baskın renk gösterilir (beyaz/gri boşluk yerine).
 */
export const FotpuImage: React.FC<FotpuImageProps> = ({
  uri,
  style,
  placeholderColor,
  priority = 'normal',
  resizeMode = 'cover',
  onLoad,
  onError,
}) => {
  const [hasError, setHasError] = useState(false);
  const normalizedUri = normalizeImageUri(uri);

  useEffect(() => {
    setHasError(false);
  }, [uri]);

  const bg = { backgroundColor: placeholderColor || AppColors.surfaceMuted };

  if (!normalizedUri || hasError) {
    return <View style={[styles.container, bg, style as StyleProp<ViewStyle>]} />;
  }

  return (
    <View style={[styles.container, bg, style as StyleProp<ViewStyle>]}>
      <FastImage
        style={StyleSheet.absoluteFill}
        source={{ uri: normalizedUri, priority: PRIORITY[priority], cache: FastImage.cacheControl.immutable }}
        resizeMode={RESIZE[resizeMode]}
        onLoad={onLoad}
        onError={() => {
          setHasError(true);
          onError?.();
        }}
      />
    </View>
  );
};

/** Sonraki sayfanın küçük resimlerini önceden indirir (kullanıcı kaydırdığında anında görünür). */
export const prefetchImages = (uris: Array<string | null | undefined>) => {
  const sources = uris
    .map((u) => normalizeImageUri(u))
    .filter((u): u is string => !!u)
    .map((u) => ({ uri: u, priority: FastImage.priority.low }));
  if (sources.length > 0) FastImage.preload(sources);
};

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
  },
});
