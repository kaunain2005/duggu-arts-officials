import type { ReactNode } from 'react';

export function InfoPage({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      <header className="border-border mb-9 border-b pb-8">
        <p className="text-primary text-xs font-bold uppercase tracking-[0.2em]">{eyebrow}</p>
        <h1 className="text-foreground mt-3 font-serif text-4xl font-medium tracking-tight sm:text-5xl">
          {title}
        </h1>
        <p className="text-muted-foreground mt-4 max-w-2xl leading-7">{intro}</p>
      </header>
      <div className="text-muted-foreground [&_h2]:text-foreground [&_a]:text-primary space-y-8 text-sm leading-7 [&_a]:font-semibold [&_a]:underline-offset-4 hover:[&_a]:underline [&_h2]:mb-2 [&_h2]:font-serif [&_h2]:text-2xl [&_h2]:font-medium [&_p]:max-w-3xl [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
        {children}
      </div>
    </main>
  );
}
