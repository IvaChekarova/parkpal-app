import React, { useState } from 'react';
import { View, TextInput, Text, TouchableOpacity, StyleSheet, TextInputProps, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../providers/ThemeProvider';
import { Colors, Typography, BorderRadius, Spacing } from '../../theme/colors';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  icon?: string;
  rightIcon?: string;
  onRightIconPress?: () => void;
  containerStyle?: ViewStyle;
}

export const Input: React.FC<InputProps> = ({
  label, error, icon, rightIcon, onRightIconPress,
  containerStyle, secureTextEntry, multiline, style, ...props
}) => {
  const { colors, isDark } = useTheme();
  const [isFocused, setIsFocused] = useState(false);
  const [isSecure, setIsSecure] = useState(secureTextEntry);

  const borderColor = error ? Colors.error : isFocused ? Colors.primary : colors.border;

  return (
    <View style={[styles.container, containerStyle]}>
      {label && (
        <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      )}
      <View style={[
        styles.inputWrapper,
        multiline && styles.multilineWrapper,
        { backgroundColor: colors.surface, borderColor },
        isFocused && styles.focused,
      ]}>
        {icon && (
          <Ionicons name={icon as any} size={18} color={isFocused ? Colors.primary : colors.textMuted} style={styles.icon} />
        )}
        <TextInput
          style={[
            styles.input,
            multiline ? styles.multilineInput : styles.singleLineInput,
            { color: colors.text },
            style,
          ]}
          placeholderTextColor={colors.textMuted}
          secureTextEntry={isSecure}
          multiline={multiline}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          {...props}
        />
        {secureTextEntry && (
          <TouchableOpacity onPress={() => setIsSecure(!isSecure)} style={styles.rightIcon}>
            <Ionicons name={isSecure ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textMuted} />
          </TouchableOpacity>
        )}
        {rightIcon && !secureTextEntry && (
          <TouchableOpacity onPress={onRightIconPress} style={styles.rightIcon}>
            <Ionicons name={rightIcon as any} size={18} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: Spacing.xs },
  label: { ...Typography.captionMedium, marginBottom: 2 },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    height: 52,
  },
  multilineWrapper: {
    height: 'auto',
    minHeight: 96,
    alignItems: 'flex-start',
    paddingVertical: 12,
  },
  focused: { borderWidth: 2 },
  icon: { marginRight: 10 },
  input: {
    flex: 1,
    ...Typography.body,
    includeFontPadding: false,
  },
  singleLineInput: {
    height: 50,
    lineHeight: 20,
    paddingVertical: 0,
    textAlignVertical: 'center',
  },
  multilineInput: {
    minHeight: 72,
    paddingVertical: 0,
    textAlignVertical: 'top',
  },
  rightIcon: { padding: 4 },
  error: { ...Typography.caption, color: Colors.error },
});
