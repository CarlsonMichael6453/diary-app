import { ScrollViewStyleReset } from 'expo-router/html';
import type { ReactNode } from 'react';

export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <title>Diary App</title>
        <meta name="description" content="A scrapbook diary for the web, iPhone, and Android." />
        <ScrollViewStyleReset />
        <style
          dangerouslySetInnerHTML={{
            __html: `body { background-color: #FFF1F4; }
@media (prefers-color-scheme: dark) { body { background-color: #161218; } }
/* Boot placeholder: painted by the static shell before the JS bundle runs,
   so first load shows the diary cover instead of a blank white screen.
   It only applies while #root is empty; React replaces it on mount. */
#root:empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 100vh;
  min-height: 100dvh;
  background-color: #FFF1F4;
}
#root:empty::before {
  content: "Diary";
  font-family: Georgia, "Times New Roman", serif;
  font-size: 40px;
  font-weight: 700;
  letter-spacing: 0.5px;
  color: #43303B;
}
#root:empty::after {
  content: "Opening your diary…";
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
  font-size: 16px;
  color: #96707F;
  animation: diary-boot-pulse 1.6s ease-in-out infinite;
}
@keyframes diary-boot-pulse {
  0%, 100% { opacity: 0.45; }
  50% { opacity: 1; }
}
@media (prefers-color-scheme: dark) {
  #root:empty { background-color: #161218; }
  #root:empty::before { color: #F3DCE4; }
  #root:empty::after { color: #B08D9C; }
}`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
