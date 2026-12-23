export interface BlogSource {
  title: string;
  url: string;
}

/** A post kept with the website. Same shape as the posts the backend serves, plus questions and sources. */
export interface BlogPost {
  slug: string;
  title: string;
  excerpt: string;
  seoTitle: string;
  seoDescription: string;
  authorName: string;
  publishedAt: string;
  updatedAt?: string;
  coverImage: string;
  /** Trusted HTML written in this repository. */
  content: string;
  faq: { question: string; answer: string }[];
  /** Every figure or legal point in the post links here. Open the source before adding one. */
  sources: BlogSource[];
}
