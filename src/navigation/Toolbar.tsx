import { CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import classNames from 'classnames';
import { debounce } from 'es-toolkit';
import {
  CSSProperties,
  FunctionComponent,
  MutableRefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { BaseButton } from 'waldur-ui';

import { translate } from '@/i18n';
import { PAGE_CONTAINER_CLASSNAME } from '@/navigation/pageContainer';

import { TabsList } from './TabsList';

interface OwnProps {
  /**
   * The element page actions render into (LayoutSlot `actions`), given only
   * while a page fills the slot.
   */
  actionsRef?: (element: HTMLDivElement | null) => void;
}

/**
 * Scrolls the tab row by most of its visible width. The arrows are named
 * buttons so a pointer, a keyboard or a screen reader can use them; a
 * keyboard user can also just Tab through the links, which the browser
 * scrolls into view. They sit at the ends of the tab row (its wrapper is
 * their containing block), over the padding the row keeps free for them.
 */
const TabsScrollArrows: FunctionComponent<{
  scrollRef: MutableRefObject<HTMLDivElement>;
}> = ({ scrollRef }) => {
  const scrollBy = (direction: -1 | 1) => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollBy({
      left: direction * Math.max(node.clientWidth * 0.8, 100),
      behavior: 'smooth',
    });
  };
  return (
    <>
      <BaseButton
        variant="tertiary-ghost"
        size="sm"
        className="absolute inset-y-0 start-0 z-1 h-full bg-primary"
        iconNode={<CaretLeftIcon weight="bold" />}
        aria-label={translate('Scroll tabs left')}
        onClick={() => scrollBy(-1)}
      />
      <BaseButton
        variant="tertiary-ghost"
        size="sm"
        className="absolute inset-y-0 end-0 z-1 h-full bg-primary"
        iconNode={<CaretRightIcon weight="bold" />}
        aria-label={translate('Scroll tabs right')}
        onClick={() => scrollBy(1)}
      />
    </>
  );
};

export const Toolbar: FunctionComponent<OwnProps> = ({ actionsRef }) => {
  const tabsScrollRef = useRef<HTMLDivElement>();
  const tabsWrapperRef = useRef<HTMLElement>();
  const [showScrollArrows, setShowScrollArrows] = useState(false);
  // Fade the ends that have more tabs past them, so no label shows cut.
  const [fades, setFades] = useState({ start: false, end: false });
  const updateFades = useCallback(() => {
    const row = tabsScrollRef.current;
    if (!row) return;
    const start = row.scrollLeft > 1;
    const end = row.scrollLeft + row.clientWidth < row.scrollWidth - 1;
    setFades((prev) =>
      prev.start === start && prev.end === end ? prev : { start, end },
    );
  }, []);

  const updateSize = useCallback(
    debounce(() => {
      if (!tabsWrapperRef.current || !tabsScrollRef.current) return;
      setShowScrollArrows(
        tabsWrapperRef.current.clientWidth > tabsScrollRef.current.clientWidth,
      );
      updateFades();
    }, 250),
    [tabsScrollRef.current, tabsWrapperRef.current],
  );

  useLayoutEffect(() => {
    window.addEventListener('resize', updateSize);
    updateSize();

    return () => window.removeEventListener('resize', updateSize);
  }, [
    updateSize,
    /* watch wrapper width to check arrows, on page loaded */
    tabsWrapperRef.current?.clientWidth,
  ]);

  // Bring the current tab into the row's view, so a tab past the row's edge
  // still shows as selected. The tabs render after the row, so watch for them.
  useEffect(() => {
    const row = tabsScrollRef.current;
    const nav = tabsWrapperRef.current;
    if (!row || !nav) return;
    const reveal = () => {
      const tab = nav.querySelector<HTMLElement>('[aria-current]');
      if (!tab) return;
      const rowBox = row.getBoundingClientRect();
      const tabBox = tab.getBoundingClientRect();
      if (tabBox.left < rowBox.left || tabBox.right > rowBox.right) {
        row.scrollLeft +=
          tabBox.left - rowBox.left - rowBox.width / 2 + tabBox.width / 2;
      }
      updateFades();
    };
    reveal();
    const observer = new MutationObserver(reveal);
    observer.observe(nav, {
      subtree: true,
      childList: true,
      attributeFilter: ['aria-current'],
    });
    return () => observer.disconnect();
  }, [updateFades]);

  return (
    <div
      // The waldur-integration-testing suite selects the page tabs by this
      // (docs/e2e-locators.md).
      data-testid="page-toolbar"
      className="flex items-center h-[55px] lg:h-[60px] bg-primary border-y border-y-secondary"
    >
      <div
        className={classNames(
          PAGE_CONTAINER_CLASSNAME,
          'flex items-center justify-between',
        )}
      >
        {/* The tabs take the room the actions leave and scroll inside it,
            without a scrollbar: the arrows (or a Tab, a swipe, a wheel)
            scroll them. */}
        <div className="relative flex min-w-0 flex-1 self-stretch">
          {showScrollArrows && <TabsScrollArrows scrollRef={tabsScrollRef} />}
          <div
            ref={tabsScrollRef}
            onScroll={updateFades}
            // The arrows cover 32px at each end and the tabs fade out over the
            // next 24px; snapping stops the row on a whole tab past both.
            className={classNames(
              'flex min-w-0 flex-1 items-center overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
              showScrollArrows &&
                'px-[32px] snap-x snap-mandatory scroll-px-14 [mask-image:linear-gradient(to_right,transparent_calc(var(--fade-start)-24px),currentColor_var(--fade-start),currentColor_calc(100%-var(--fade-end)),transparent_calc(100%-var(--fade-end)+24px))]',
            )}
            style={
              {
                '--fade-start': fades.start ? '56px' : '0px',
                '--fade-end': fades.end ? '56px' : '0px',
              } as CSSProperties
            }
          >
            <nav ref={tabsWrapperRef} aria-label={translate('Page tabs')}>
              <ul className="m-0 flex w-full list-none items-stretch gap-[8px] p-0 text-sm font-semibold *:snap-start">
                <TabsList />
              </ul>
            </nav>
          </div>
        </div>
        {actionsRef && (
          <div
            ref={actionsRef}
            className="flex shrink-0 items-center gap-[0.5rem] lg:gap-[0.75rem] ps-[0.75rem]"
          />
        )}
      </div>
    </div>
  );
};
