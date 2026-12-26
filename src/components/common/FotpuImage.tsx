import React, { useEffect, useState } from 'react';
import { LayoutChangeEvent } from 'react-native';
import { StyleSheet, View, StyleProp, ViewStyle, ImageStyle } from 'react-native';
import FastImage, { Priority, ResizeMode } from 'react-native-fast-image';
import { AppColors } from '@/theme/colors';
import { ENV } from '@/config/env';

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

/** Uygulamanın backend'e ulaştığı adresin kökü (geliştirmede http://localhost:5041). */
const API_ORIGIN = (ENV.API_BASE_URL.match(/^https?:\/\/[^/]+/) || [ENV.API_BASE_URL])[0];

/** Geliştirme ortamındaki eski/iç adreslerle (docker, emülatör) kaydedilmiş medya URL'leri backend'in gerçek adresine çevrilir. */
const DEV_MEDIA_HOST = /^http:\/\/(api:8080|10\.0\.2\.2:5041|127\.0\.0\.1:5041|localhost:5041)/;

export const normalizeImageUri = (uri?: string | null): string | undefined => {
  if (!uri) return undefined;
  return uri.replace(DEV_MEDIA_HOST, API_ORIGIN);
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
  // Görsel, kutunun gerçek boyutu bilinene kadar istenmez. Glide isteği başlattığı andaki boyuta göre kırpar;
  // ilk ölçümden önce başlarsa resim önce yanlış (yakın) kırpılmış görünür, ölçüm gelince uzaklaşır.
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width <= 0 || height <= 0) return;
    const w = Math.round(width);
    const h = Math.round(height);
    setSize((prev) => (prev && prev.width === w && prev.height === h ? prev : { width: w, height: h }));
  };
  const normalizedUri = normalizeImageUri(uri);

  useEffect(() => {
    setHasError(false);
  }, [uri]);

  const bg = { backgroundColor: placeholderColor || AppColors.surfaceMuted };

  if (!normalizedUri || hasError) {
    return <View style={[styles.container, bg, style as StyleProp<ViewStyle>]} />;
  }

  return (
    <View style={[styles.container, bg, style as StyleProp<ViewStyle>]} onLayout={handleLayout}>
      {size ? (
      <FastImage
        key={`${size.width}x${size.height}`}
        style={{ position: 'absolute', top: 0, left: 0, width: size.width, height: size.height }}
        source={{ uri: normalizedUri, priority: PRIORITY[priority], cache: FastImage.cacheControl.immutable }}
        resizeMode={RESIZE[resizeMode]}
        onLoad={onLoad}
        onError={() => {
          setHasError(true);
          onError?.();
        }}
      />
      ) : null}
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
