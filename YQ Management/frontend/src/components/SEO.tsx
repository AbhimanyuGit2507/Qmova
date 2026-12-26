import React from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { SITE } from '@/config/site';
import type { BackendPublicPlan } from '@/config/qmova-pricing';

interface FAQItem {
  question: string;
  answer: string;
}

interface BreadcrumbItem {
  name: string;
  url: string;
}

interface SEOProps {
  title?: string;
  description?: string;
  image?: string;
  /** Says what the share image shows. */
  imageAlt?: string;
  keywords?: string[] | string;
  noindex?: boolean;
  faq?: FAQItem[];
  breadcrumbs?: BreadcrumbItem[];
  /** Plans shown on this page. Adds the product and its real prices to the structured data. */
  offers?: BackendPublicPlan[];
  /** Set on a blog post. */
  article?: { headline: string; publishedAt?: string | null; updatedAt?: string; authorName?: string };
}

type JsonLdNode = { '@type': string } & Record<string, unknown>;

export default function SEO({ 
  title = "Qmova | Queue and appointment software",
  description = "Queue and appointment software for clinics and busy front desks. People join by QR code, see their place on their phone and are called on your waiting-room TV.",
  image = "/media/og/qmova.jpg",
  imageAlt = "Qmova, queue and appointment software",
  keywords = [],
  noindex = false,
  faq,
  breadcrumbs,
  offers,
  article,
}: SEOProps) {
  const router = useRouter();
  const baseUrl = SITE.url;
  const cleanPath = (router.asPath || '/').split(/[?#]/)[0];
  const canonicalUrl = `${baseUrl}${cleanPath === '/' ? '' : cleanPath}`;
  const fullImageUrl = image.startsWith('http') ? image : `${baseUrl}${image.startsWith('/') ? '' : '/'}${image}`;
  const keywordsString = Array.isArray(keywords) ? keywords.join(', ') : keywords;

  const graphItems: JsonLdNode[] = [
    {
      "@type": "Organization",
      "@id": `${baseUrl}/#organization`,
      "name": "Qmova",
      "url": baseUrl,
      "logo": `${baseUrl}/qmova-light-logo.png`,
      "sameAs": [
        "https://yqbuddy.com"
      ]
    },
    {
      "@type": "WebSite",
      "@id": `${baseUrl}/#website`,
      "url": baseUrl,
      "name": "Qmova",
      "publisher": {
        "@id": `${baseUrl}/#organization`
      }
    }
  ];

  graphItems.push({
    "@type": "WebPage",
    "@id": `${canonicalUrl}#webpage`,
    "url": canonicalUrl,
    "name": title,
    "description": description,
    "isPartOf": { "@id": `${baseUrl}/#website` },
    "primaryImageOfPage": fullImageUrl
  });

  if (offers?.length) {
    const prices = offers.map((o) => o.price / 100);
    graphItems.push({
      "@type": "SoftwareApplication",
      "@id": `${baseUrl}/#software`,
      "name": "Qmova",
      "applicationCategory": "BusinessApplication",
      "operatingSystem": "Web browser",
      "url": baseUrl,
      "description": description,
      "publisher": { "@id": `${baseUrl}/#organization` },
      "offers": {
        "@type": "AggregateOffer",
        "priceCurrency": offers[0].currency,
        "lowPrice": Math.min(...prices),
        "highPrice": Math.max(...prices),
        "offerCount": offers.length
      }
    });
  }

  if (article) {
    graphItems.push({
      "@type": "Article",
      "@id": `${canonicalUrl}#article`,
      "headline": article.headline,
      "description": description,
      "image": fullImageUrl,
      "mainEntityOfPage": canonicalUrl,
      "datePublished": article.publishedAt,
      "dateModified": article.updatedAt ?? article.publishedAt,
      "author": { "@type": "Organization", "name": article.authorName || "Qmova" },
      "publisher": { "@id": `${baseUrl}/#organization` }
    });
  }

  if (faq && faq.length > 0) {
    graphItems.push({
      "@type": "FAQPage",
      "@id": `${canonicalUrl}#faq`,
      "mainEntity": faq.map((item) => ({
        "@type": "Question",
        "name": item.question,
        "acceptedAnswer": {
          "@type": "Answer",
          "text": item.answer
        }
      }))
    });
  }

  if (breadcrumbs && breadcrumbs.length > 0) {
    graphItems.push({
      "@type": "BreadcrumbList",
      "@id": `${canonicalUrl}#breadcrumb`,
      "itemListElement": breadcrumbs.map((crumb, idx) => ({
        "@type": "ListItem",
        "position": idx + 1,
        "name": crumb.name,
        "item": crumb.url.startsWith('http') ? crumb.url : `${baseUrl}${crumb.url}`
      }))
    });
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": graphItems
  };

  return (
    <Head>
      <title>{title}</title>
      <meta name="description" content={description} />
      {keywordsString && <meta name="keywords" content={keywordsString} />}
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      
      {/* Robots & Indexing */}
      {noindex ? (
        <meta name="robots" content="noindex, nofollow" />
      ) : (
        <>
          <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
          <meta name="googlebot" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
        </>
      )}

      {/* Canonical */}
      <link rel="canonical" href={canonicalUrl} />
      
      {/* OpenGraph */}
      <meta property="og:site_name" content="Qmova" />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:image" content={fullImageUrl} />
      <meta property="og:image:alt" content={imageAlt} />
      <meta property="og:type" content={article ? "article" : "website"} />
      
      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={fullImageUrl} />
      <meta name="twitter:image:alt" content={imageAlt} />

      {/* Structured Data */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />

      {/* Theme */}
      <meta name="theme-color" content="#0E1733" />
      <link rel="icon" href="/favicon.ico" />
      <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
      <link key="portal-manifest" rel="manifest" href="/api/manifest" />
    </Head>
  );
}
