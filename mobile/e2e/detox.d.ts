declare namespace Detox {
  interface Matcher {
    id(id: string): Matcher;
    text(text: string): Matcher;
    label(label: string): Matcher;
  }

  interface ElementActions {
    tap(): Promise<void>;
    typeText(text: string): Promise<void>;
    replaceText(text: string): Promise<void>;
    clearText(): Promise<void>;
    scrollTo(edge: 'top' | 'bottom' | 'left' | 'right'): Promise<void>;
  }

  interface ExpectChain {
    toBeVisible(): Promise<void>;
    toExist(): Promise<void>;
    not: {
      toBeVisible(): Promise<void>;
      toExist(): Promise<void>;
    };
  }

  interface WaitForChain {
    toBeVisible(): { withTimeout(ms: number): Promise<void> };
    not: {
      toBeVisible(): { withTimeout(ms: number): Promise<void> };
    };
  }

  interface Device {
    launchApp(params?: { newInstance?: boolean; delete?: boolean }): Promise<void>;
    reloadReactNative(): Promise<void>;
    pressBack(): Promise<void>;
    terminateApp(): Promise<void>;
  }
}

declare const device: Detox.Device;
declare const by: Detox.Matcher;
declare function element(matcher: unknown): Detox.ElementActions;
declare function waitFor(el: unknown): Detox.WaitForChain;
declare function expect(el: unknown): Detox.ExpectChain;
