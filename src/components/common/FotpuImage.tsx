import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Image, ImageProps, Platform } from 'react-native';

interface FotpuImageProps extends Omit<ImageProps, 'source'> {
  uri?: string | null;
  containerClassName?: string;
}

const normalizeImageUri = (uri?: string | null): string | undefined => {
  if (!uri) return undefined;
  if (Platform.OS === 'android') {
    return uri
      .replace('http://localhost:5041', 'http://10.0.2.2:5041')
      .replace('http://api:8080', 'http://10.0.2.2:5041')
      .replace('http://127.0.0.1:5041', 'http://10.0.2.2:5041');
  }
  return uri;
};

export const FotpuImage: React.FC<FotpuImageProps> = ({
  uri,
  style,
  containerClassName = '',
  ...rest
}) => {
  const [hasError, setHasError] = useState(false);
  const normalizedUri = normalizeImageUri(uri);

  useEffect(() => {
    setHasError(false);
  }, [uri]);

  if (!normalizedUri || hasError) {
    return (
      <View
        style={[styles.placeholder, style]}
      />
    );
  }

  return (
    <View style={[styles.container, style]}>
      <Image
        style={StyleSheet.absoluteFill}
        source={{ uri: normalizedUri }}
        onError={() => setHasError(true)}
        resizeMode="cover"
        {...rest}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    backgroundColor: '#F3F4F6',
  },
  placeholder: {
    overflow: 'hidden',
    backgroundColor: '#E5E7EB',
  },
});
