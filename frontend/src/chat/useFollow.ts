import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

/** Follow the stream inside the chat, leaving the surrounding app and composer in place. */
export function useFollow(changeKey: unknown, newestExchangeId: string | null, scrollRef: RefObject<HTMLElement | null>, empty = false) {
  const [endHidden, setEndHidden] = useState(false);
  const follow = useRef(true);
  const newest = useRef<string | null>(null);
  const measure = useCallback(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    setEndHidden(!empty && scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop > 40);
  }, [scrollRef, empty]);
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return undefined;
    const onScroll = () => {
      follow.current = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop < 80;
      measure();
    };
    const onWheel = (event: WheelEvent) => { if (event.deltaY < 0) follow.current = false; };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    scroller.addEventListener('wheel', onWheel, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    const watchContents = () => {
      observer.disconnect();
      observer.observe(scroller);
      Array.from(scroller.children).forEach((child) => observer.observe(child));
      measure();
    };
    watchContents();
    const contents = new MutationObserver(watchContents);
    contents.observe(scroller, { childList: true });
    return () => { scroller.removeEventListener('scroll', onScroll); scroller.removeEventListener('wheel', onWheel); observer.disconnect(); contents.disconnect(); };
  }, [scrollRef, measure]);
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    if (empty) {
      newest.current = null;
      follow.current = true;
      scroller.scrollTop = 0;
      measure();
      return;
    }
    if (newestExchangeId !== newest.current) { newest.current = newestExchangeId; follow.current = true; }
    if (follow.current) scroller.scrollTop = scroller.scrollHeight;
    measure();
  }, [changeKey, newestExchangeId, scrollRef, measure, empty]);
  const jump = () => {
    follow.current = true;
    const scroller = scrollRef.current;
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
    scroller?.focus({ preventScroll: true });
    measure();
  };
  return { endHidden, jump };
}
