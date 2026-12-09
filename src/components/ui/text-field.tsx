import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useState, type Ref } from 'react';
import {
  Pressable,
  Text,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';

import { useT } from '@/providers/language-provider';
import { tc } from '@/lib/theme';

type Props = TextInputProps & {
  label: string;
  icon: SymbolViewProps['name'];
  error?: string;
  /** Adds a show / hide toggle and hides the text by default. */
  secure?: boolean;
  ref?: Ref<TextInputInstance>;
};

export function TextField({ label, icon, error, secure, ref, onFocus, onBlur, ...input }: Props) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const t = useT();

  const border = error ? 'border-red-400' : focused ? 'border-brand' : 'border-brand-light-a20';

  return (
    <View className="gap-2">
      <Text maxFontSizeMultiplier={1.4} className="pl-1 text-sm font-semibold text-white-a80">
        {label}
      </Text>
      <View className={`h-14 flex-row items-center gap-3 rounded-xl border bg-card px-5 ${border}`}>
        <SymbolView name={icon} size={18} tintColor={focused ? tc('#3ddc68') : tc('#8fa396')} />
        <TextInput
          ref={ref}
          {...input}
          secureTextEntry={secure ? hidden : input.secureTextEntry}
          placeholderTextColor={tc('#6f8577')}
          selectionColor={tc('#3ddc68')}
          cursorColor={tc('#3ddc68')}
          maxFontSizeMultiplier={1.4}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          className="h-full flex-1 text-base text-white"
        />
        {secure ? (
          <Pressable
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t(hidden ? 'prof.password.show' : 'prof.password.hide')}
            onPress={() => setHidden((h) => !h)}>
            <SymbolView
              name={
                hidden
                  ? { ios: 'eye', android: 'visibility', web: 'visibility' }
                  : { ios: 'eye.slash', android: 'visibility_off', web: 'visibility_off' }
              }
              size={18}
              tintColor={tc('#8fa396')}
            />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text maxFontSizeMultiplier={1.4} className="pl-5 text-xs text-red-400">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
