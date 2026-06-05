import React from 'react';
import { TouchableOpacity, Text, ActivityIndicator, StyleSheet, ViewStyle, TextStyle } from 'react-native';
import { useTheme } from '../../providers/ThemeProvider';
import { Colors, Typography, BorderRadius } from '../../theme/colors';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  title, onPress, variant = 'primary', size = 'md',
  loading = false, disabled = false, style, textStyle, fullWidth = true,
}) => {
  const { isDark } = useTheme();

  const getSizeStyles = () => {
    switch (size) {
      case 'sm': return { height: 40, paddingHorizontal: 16 };
      case 'lg': return { height: 58, paddingHorizontal: 24 };
      default: return { height: 50, paddingHorizontal: 20 };
    }
  };

  const getVariantStyles = (): ViewStyle => {
    switch (variant) {
      case 'primary':
        return { backgroundColor: Colors.primary };
      case 'secondary':
        return { backgroundColor: isDark ? Colors.dark.surfaceElevated : Colors.light.surfaceElevated };
      case 'outline':
        return { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: Colors.primary };
      case 'ghost':
        return { backgroundColor: 'transparent' };
      case 'danger':
        return { backgroundColor: Colors.error };
      default:
        return { backgroundColor: Colors.primary };
    }
  };

  const getTextColor = () => {
    switch (variant) {
      case 'primary': case 'danger': return '#FFFFFF';
      case 'outline': case 'ghost': return Colors.primary;
      case 'secondary': return isDark ? Colors.dark.text : Colors.light.text;
      default: return '#FFFFFF';
    }
  };

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
      style={[
        styles.base,
        getSizeStyles(),
        getVariantStyles(),
        fullWidth && { width: '100%' },
        (disabled || loading) && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={getTextColor()} size="small" />
      ) : (
        <Text style={[
          styles.text,
          size === 'sm' ? Typography.buttonSmall : Typography.button,
          { color: getTextColor() },
          textStyle,
        ]}>
          {title}
        </Text>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  base: {
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  text: { textAlign: 'center' },
  disabled: { opacity: 0.5 },
});
