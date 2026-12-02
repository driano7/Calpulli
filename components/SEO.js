import Head from 'next/head'
import { useRouter } from 'next/router'
import siteMetadata from '@/data/siteMetadata'
import { buildCanonicalUrl, buildBlogPostingEntity } from '@/lib/seo'
import JsonLd from '@/components/JsonLd'

const CommonSEO = ({ title, description, ogType, ogImage, twImage, canonicalUrl }) => {
  const router = useRouter()
  const canonical = buildCanonicalUrl(canonicalUrl || router.asPath)
  return (
    <Head>
      <title>{title}</title>
      <meta name="robots" content="index, follow" />
      <meta name="description" content={description} />
      <meta property="og:url" content={canonical} />
      <meta property="og:type" content={ogType} />
      <meta property="og:site_name" content={siteMetadata.title} />
      <meta property="og:description" content={description} />
      <meta property="og:title" content={title} />
      {ogImage.constructor.name === 'Array' ? (
        ogImage.map(({ url }) => <meta property="og:image" content={url} key={url} />)
      ) : (
        <meta property="og:image" content={ogImage} key={ogImage} />
      )}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:site" content={siteMetadata.twitter} />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={twImage} />
      <link rel="canonical" href={canonical} />
    </Head>
  )
}

export const PageSEO = ({
  title,
  description,
  jsonLd,
  canonicalUrl,
  ogImage,
  ogType = 'website',
}) => {
  const ogImageUrl = ogImage
    ? buildCanonicalUrl(ogImage)
    : buildCanonicalUrl(siteMetadata.socialBanner)
  const twImageUrl = ogImageUrl
  return (
    <>
      <CommonSEO
        title={title}
        description={description}
        ogType={ogType}
        ogImage={ogImageUrl}
        twImage={twImageUrl}
        canonicalUrl={canonicalUrl}
      />
      {jsonLd ? <JsonLd data={jsonLd} /> : null}
    </>
  )
}

export const TagSEO = ({ title, description }) => {
  const ogImageUrl = buildCanonicalUrl(siteMetadata.socialBanner)
  const twImageUrl = ogImageUrl
  const router = useRouter()
  return (
    <>
      <CommonSEO
        title={title}
        description={description}
        ogType="website"
        ogImage={ogImageUrl}
        twImage={twImageUrl}
      />
      <Head>
        <link
          rel="alternate"
          type="application/rss+xml"
          title={`${description} - RSS feed`}
          href={buildCanonicalUrl(`${router.asPath}/feed.xml`)}
        />
      </Head>
    </>
  )
}

export const BlogSEO = ({
  authorDetails,
  title,
  summary,
  date,
  lastmod,
  url,
  images = [],
  canonicalUrl,
  alternateSlug,
  lang,
  slug,
}) => {
  const router = useRouter()
  const currentPath = canonicalUrl || `/blog/${slug || router.asPath.replace(/^\\/blog\\//, '')}`
  const alternatePath = alternateSlug ? `/blog/${alternateSlug}` : null
  const isEs = lang === 'es' || (typeof lang === 'string' && lang.startsWith('es-'))
  const esPath = alternatePath ? (isEs ? currentPath : alternatePath) : null
  const enPath = alternatePath ? (isEs ? alternatePath : currentPath) : null
  let imagesArr =
    images.length === 0
      ? [siteMetadata.socialBanner]
      : typeof images === 'string'
      ? [images]
      : images

  const featuredImages = imagesArr.map((img) => {
    return {
      '@type': 'ImageObject',
      url: buildCanonicalUrl(img),
    }
  })

  const structuredData = buildBlogPostingEntity({
    title,
    summary,
    date,
    lastmod,
    url: url || buildCanonicalUrl(router.asPath),
    images,
    author: authorDetails?.[0]?.name || siteMetadata.author,
    language: isEs ? 'es-MX' : 'en',
  })

  const twImageUrl = featuredImages[0].url

  return (
    <>
      <CommonSEO
        title={title}
        description={summary}
        ogType="article"
        ogImage={featuredImages}
        twImage={twImageUrl}
        canonicalUrl={canonicalUrl}
      />
      <Head>
        {alternatePath && esPath && enPath && (
          <>
            <link rel="alternate" hrefLang="es-MX" href={buildCanonicalUrl(esPath)} />
            <link rel="alternate" hrefLang="en" href={buildCanonicalUrl(enPath)} />
            <link rel="alternate" hrefLang="x-default" href={buildCanonicalUrl(enPath)} />
          </>
        )}
        {date && <meta property="article:published_time" content={new Date(date).toISOString()} />}
        {lastmod && (
          <meta property="article:modified_time" content={new Date(lastmod).toISOString()} />
        )}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structuredData, null, 2),
          }}
        />
      </Head>
    </>
  )
}
