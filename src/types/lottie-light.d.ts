// lottie 的轻量播放器（只带 svg 渲染器）没有单独的类型，这里补一个最小声明。
declare module 'lottie-web/build/player/lottie_light' {
  import type { AnimationConfigWithData, AnimationItem } from 'lottie-web';
  const lottie: {
    loadAnimation(params: AnimationConfigWithData): AnimationItem;
    destroy(name?: string): void;
  };
  export default lottie;
}