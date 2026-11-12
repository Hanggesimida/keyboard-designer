'use client';

import { ThemeProvider } from 'next-themes';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      disableTransitionOnChange
      // Locale switches remount this client provider. React 19 errors if
      // next-themes' FOUC <script> is rendered on the client; SSR still emits JS.
      scriptProps={
        typeof window === 'undefined'
          ? undefined
          : { type: 'application/json' }
      }
    >
      {children}
    </ThemeProvider>
  );
}
