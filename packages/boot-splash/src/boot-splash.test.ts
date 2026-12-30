import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import script from './boot-splash.js?raw';

const root = document.documentElement;

// Runs the real script, as the browser does from <head>.
const run = () => new Function(script)();

const cache = (branding: unknown) =>
  localStorage.setItem('waldur/boot-splash', JSON.stringify(branding));

const prop = (name: string) => root.style.getPropertyValue(name);

describe('boot-splash.js', () => {
  beforeEach(() => {
    localStorage.clear();
    root.removeAttribute('style');
    [...root.attributes].forEach((attr) => root.removeAttribute(attr.name));
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('keeps the defaults on a first visit', () => {
    run();
    expect(root.getAttribute('data-theme')).toBe('light');
    expect(root.hasAttribute('data-boot-logo')).toBe(false);
    expect(root.hasAttribute('data-boot-text-name')).toBe(false);
    expect(prop('--boot-brand')).toBe('');
  });

  it('brands the splash from the cache', () => {
    cache({
      name: 'Campus Cloud',
      color: '#7a3fcf',
      logo: 'data:image/webp;base64,AAAA',
    });
    run();
    expect(prop('--boot-brand')).toBe('#7a3fcf');
    expect(prop('--boot-logo')).toBe('url("data:image/webp;base64,AAAA")');
    expect(prop('--boot-text-name')).toBe('"Campus Cloud"');
    expect(prop('--boot-text-status')).toBe('"Starting Campus Cloud…"');
    expect(root.hasAttribute('data-boot-logo')).toBe(true);
    expect(root.hasAttribute('data-boot-text-name')).toBe(true);
    expect(root.hasAttribute('data-boot-text-slow')).toBe(false);
  });

  it('uses the cached translations', () => {
    cache({
      name: 'Campus Cloud',
      texts: {
        status: 'Käivitan: Campus Cloud…',
        slow: 'Võtab tavalisest kauem.',
        reload: 'Laadi uuesti',
      },
    });
    run();
    expect(prop('--boot-text-status')).toBe('"Käivitan: Campus Cloud…"');
    expect(prop('--boot-text-slow')).toBe('"Võtab tavalisest kauem."');
    expect(prop('--boot-text-reload')).toBe('"Laadi uuesti"');
  });

  it('keeps a name from breaking out of its CSS string', () => {
    cache({ name: 'A "quoted"\\ name\n' });
    run();
    expect(prop('--boot-text-name')).toBe('"A  quoted   name "');
  });

  it('ignores a colour that is not a hex colour', () => {
    cache({ color: 'red; background: url(x)' });
    run();
    expect(prop('--boot-brand')).toBe('');
  });

  it('ignores a malformed cache', () => {
    localStorage.setItem('waldur/boot-splash', '{not json');
    expect(run).not.toThrow();
    expect(root.hasAttribute('data-boot-text-name')).toBe(false);
  });

  describe('on a first visit', () => {
    const API = 'https://api.example.org/';

    // The API URL index.html carries, and a stubbed configuration request.
    const serve = (respond: () => Promise<unknown>) => {
      document.head.innerHTML = `<meta name="api-url" content="${API}">`;
      const fetch = vi.fn(respond);
      vi.stubGlobal('fetch', fetch);
      return fetch;
    };
    const configuration = (core: unknown) => () =>
      Promise.resolve({ ok: true, json: () => Promise.resolve(core) });
    // Lets the configuration request and its JSON settle.
    const settle = () => vi.runAllTimersAsync();

    // Images "load" as soon as they are given a source.
    class LoadedImage {
      onload: () => void;
      set src(_url: string) {
        setTimeout(() => this.onload());
      }
    }

    afterEach(() => {
      document.head.innerHTML = '';
    });

    it('starts neutral and asks the configuration whose splash it is', () => {
      const fetch = serve(() => new Promise(() => {}));
      run();
      expect(root.hasAttribute('data-boot-neutral')).toBe(true);
      expect(fetch).toHaveBeenCalledWith(`${API}api/configuration/`, {
        credentials: 'omit',
        cache: 'no-store',
      });
    });

    it('brands the splash from the configuration', async () => {
      vi.stubGlobal('Image', LoadedImage);
      serve(
        configuration({
          WALDUR_CORE: {
            SHORT_PAGE_TITLE: 'Campus Cloud',
            BRAND_COLOR: '#7a3fcf',
            SIDEBAR_LOGO_MOBILE: '/media/logo.png',
          },
        }),
      );
      run();
      await settle();
      expect(root.hasAttribute('data-boot-neutral')).toBe(false);
      expect(prop('--boot-brand')).toBe('#7a3fcf');
      expect(prop('--boot-text-name')).toBe('"Campus Cloud"');
      expect(prop('--boot-logo')).toBe(
        `url("${API}api/icons/sidebar_logo_mobile/")`,
      );
    });

    it('still brands the splash when the logo fails to load', async () => {
      vi.stubGlobal(
        'Image',
        class {
          onerror: () => void;
          set src(_url: string) {
            setTimeout(() => this.onerror());
          }
        },
      );
      serve(
        configuration({
          WALDUR_CORE: {
            SHORT_PAGE_TITLE: 'Campus Cloud',
            SIDEBAR_LOGO_MOBILE: '/media/logo.png',
          },
        }),
      );
      run();
      await settle();
      expect(root.hasAttribute('data-boot-neutral')).toBe(false);
      expect(prop('--boot-text-name')).toBe('"Campus Cloud"');
    });

    it('shows the Waldur branding on a deployment without its own', async () => {
      serve(configuration({ WALDUR_CORE: {} }));
      run();
      await settle();
      expect(root.hasAttribute('data-boot-neutral')).toBe(false);
      expect(root.hasAttribute('data-boot-logo')).toBe(false);
      expect(prop('--boot-brand')).toBe('');
      expect(prop('--boot-text-name')).toBe('"Waldur"');
    });

    it('stays neutral when the configuration fails', async () => {
      serve(() => Promise.reject(new Error('offline')));
      run();
      await settle();
      expect(root.hasAttribute('data-boot-neutral')).toBe(true);
    });
  });

  it('follows the stored theme, then the system one', () => {
    localStorage.setItem('waldur/theme/name', 'dark');
    run();
    expect(root.getAttribute('data-theme')).toBe('dark');

    localStorage.removeItem('waldur/theme/name');
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    run();
    expect(root.getAttribute('data-theme')).toBe('dark');
  });

  it('stays light when the deployment disables the dark theme', () => {
    localStorage.setItem('waldur/theme/name', 'dark');
    cache({ disableDarkTheme: true });
    run();
    expect(root.getAttribute('data-theme')).toBe('light');
  });

  it('admits a slow load after 8 seconds', () => {
    document.body.innerHTML = `
      <div class="boot-splash boot-splash--static">
        <div class="boot-splash__slow" hidden><button>Reload</button></div>
      </div>`;
    vi.spyOn(performance, 'now').mockReturnValue(0);
    run();
    const notice =
      document.body.querySelector<HTMLElement>('.boot-splash__slow');
    vi.advanceTimersByTime(7999);
    expect(notice.hidden).toBe(true);
    vi.advanceTimersByTime(1);
    expect(notice.hidden).toBe(false);
  });
});
