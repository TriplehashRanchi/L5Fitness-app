import { type ComponentProps, type Ref, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import { Keyboard, KeyboardAvoidingView, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, ScrollView, type ScrollViewInstance, TextInput } from 'react-native';

/** Room left between the box being typed in and the top of the keyboard. */
const GAP = 24;

type Props = ComponentProps<typeof ScrollView> & {
  ref?: Ref<ScrollViewInstance>;
  /**
   * true (default): the scroll view gets out of the keyboard's way itself. false: a KeyboardAvoidingView
   * around the screen already does that, so only the scrolling to the box is needed.
   */
  avoid?: boolean;
  /** Extra room at the bottom, e.g. for a button bar that sits over the bottom of the list. */
  bottomGap?: number;
};

/**
 * A ScrollView that keeps the box being typed in above the keyboard, on iPhone and Android. Android draws the
 * app edge to edge, so the system no longer makes room for the keyboard: this does it (padding as tall as the
 * keyboard), then scrolls so the focused box sits just above the keyboard. Moving to another box does the same.
 * A drop-in for ScrollView; refresh controls, refs and the rest pass straight through.
 */
export function KeyboardScroll({ ref, avoid = true, bottomGap = 0, onScroll, onLayout, onTouchEnd, scrollEventThrottle, keyboardShouldPersistTaps, children, ...rest }: Props) {
  const scroll = useRef<ScrollViewInstance>(null);
  useImperativeHandle(ref, () => scroll.current as ScrollViewInstance);
  const offset = useRef(0);
  const height = useRef(0);
  const open = useRef(false);

  /** Scrolls the focused box into the visible part, if it is in this scroll view and hidden. */
  const reveal = useCallback(() => {
    const view = scroll.current;
    const input = TextInput.State.currentlyFocusedInput();
    const content = view?.getInnerViewRef();
    if (!view || !input || !content || !height.current) return;
    // Fails quietly when the box is somewhere else (another tab, a sheet): then it is not ours to move.
    input.measureLayout(
      content,
      (_x, y, _w, h) => {
        const bottomNeeded = y + h + GAP + bottomGap;
        const visibleBottom = offset.current + height.current;
        if (bottomNeeded > visibleBottom) view.scrollTo({ y: bottomNeeded - height.current, animated: true });
        else if (y - GAP < offset.current) view.scrollTo({ y: Math.max(0, y - GAP), animated: true });
      },
      () => {}
    );
  }, [bottomGap]);

  useEffect(() => {
    // After the keyboard is up the view has shrunk, so wait a moment for the new size.
    const shown = Keyboard.addListener('keyboardDidShow', () => {
      open.current = true;
      setTimeout(reveal, 120);
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      open.current = false;
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [reveal]);

  const list = (
    <ScrollView
      ref={scroll}
      keyboardShouldPersistTaps={keyboardShouldPersistTaps ?? 'handled'}
      scrollEventThrottle={scrollEventThrottle ?? 16}
      onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
        offset.current = e.nativeEvent.contentOffset.y;
        onScroll?.(e);
      }}
      onLayout={(e: LayoutChangeEvent) => {
        height.current = e.nativeEvent.layout.height;
        if (open.current) setTimeout(reveal, 0);
        onLayout?.(e);
      }}
      // Tapping another box while the keyboard is up: bring that one into view too.
      onTouchEnd={(e) => {
        if (open.current) setTimeout(reveal, 250);
        onTouchEnd?.(e);
      }}
      {...rest}>
      {children}
    </ScrollView>
  );
  if (!avoid) return list;
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      {list}
    </KeyboardAvoidingView>
  );
}
