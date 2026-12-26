import React from 'react';
import { TouchableOpacity, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from '@/store/languageStore';
import { ArrowLeftIcon } from './Icons';
import { AppColors } from '@/theme/colors';

type BackButtonProps = {
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
};

/** Başlıkların sol üstündeki geri düğmesi: açık gri yuvarlak zemin üzerinde belirgin ok. */
export const BackButton: React.FC<BackButtonProps> = ({ onPress, style }) => {
  const navigation = useNavigation();
  const { t } = useTranslation();
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress ?? (() => navigation.goBack())}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={t('common.back')}
      style={[styles.button, style]}
    >
      <ArrowLeftIcon size={22} color={AppColors.ink} strokeWidth={2.4} />
    </TouchableOpacity>
  );
};

export const BACK_BUTTON_SIZE = 40;

const styles = StyleSheet.create({
  button: {
    width: BACK_BUTTON_SIZE,
    height: BACK_BUTTON_SIZE,
    borderRadius: BACK_BUTTON_SIZE / 2,
    backgroundColor: '#F1F1F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
