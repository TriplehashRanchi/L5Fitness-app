import Svg, { Path } from 'react-native-svg';

/** The streak flame, in a flame's own colours: the same in every theme. */
export function FlameArt({ width }: { width: number }) {
  return (
    <Svg width={width} height={width * 1.32} viewBox="0 0 200 264">
    <Path d="M84 2C66 14 2 92 2 166c0 62 44 98 98 98s98-36 98-98c0-58-30-116-48-134-12 8-32 34-42 58C104 50 98 14 84 2Z" fill="#ff7a1a" />
    <Path d="M84 82c-18 12-48 58-48 104 0 48 28 74 64 74s66-26 66-74c0-28-10-54-20-64-12 4-28 14-36 24-4-28-14-56-26-64Z" fill="#ffae00" />
    <Path d="M88 174c-10 6-20 26-20 46 0 26 14 40 33 40s33-14 33-40c0-16-6-30-12-34-6 2-12 10-16 18-4-12-10-26-18-30Z" fill="#ffdd00" />
    </Svg>
  );
}
