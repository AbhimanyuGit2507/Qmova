import React from 'react';
import Sidebar from './Sidebar';
import TableOfContents from './TableOfContents';
import SiteShell from '../landing/SiteShell';
import { SidebarSection } from '../../lib/docs';

interface DocsLayoutProps {
  children: React.ReactNode;
  sections: SidebarSection[];
  title: string;
  description?: string;
}

export default function DocsLayout({ children, sections, title, description }: DocsLayoutProps) {
  return (
    <SiteShell title={`${title} | Qmova Docs`} description={description}>
      <div className="qi-ground-paper pt-24 pb-16 min-h-screen">
        <div className="qm-container max-w-[1360px]">
          <div className="flex flex-col md:flex-row gap-8 lg:gap-12">
            <Sidebar sections={sections} />
            <main className="flex-1 min-w-0 py-4">{children}</main>
            <TableOfContents />
          </div>
        </div>
      </div>
    </SiteShell>
  );
}
