import Gallery from "@/components/Gallery";
import { descriptionToHtml, galleryPath } from "@/lib/cms";
import { artworkPageTitle, documentTitle } from "@/lib/seo";

/**
 * A category gallery, shared by the gallery page and every artwork page of that
 * category (they look identical; an artwork page opens the lightbox on top).
 *
 * heading: the page's main heading (h1). On the gallery page it is the category
 * heading; on an artwork page the artwork title is the h1, so the category
 * heading becomes an h2 with the same look.
 */
export default function CategoryGallery({ category, groups, heading }) {
  const basePath = galleryPath(category.slug);
  // Browser tab titles while the lightbox changes the address inside the page.
  const galleryTitle = documentTitle(category.name);
  const titledGroups = groups.map((g) => ({
    ...g,
    photos: g.photos.map((p) => ({ ...p, pageTitle: documentTitle(artworkPageTitle(p, category)) })),
  }));
  // A heading at the very beginning of the category text is the heading of the page.
  const [, categoryHeading = "", html] = descriptionToHtml(category.description).match(/^(?:<h2[^>]*>(.*?)<\/h2>)?\s*(.*)$/s);
  const CategoryHeading = heading ? "h2" : "h1";

  // Without a description in the CMS the page is just the gallery.
  if (!categoryHeading && !html) {
    return (
      <>
        <h1 className="sr-only">{heading ?? `${category.name} – Werke von Mehmet Bostanci`}</h1>
        <Gallery groups={titledGroups} basePath={basePath} galleryTitle={galleryTitle} />
      </>
    );
  }

  // With a description: text next to the gallery (layout of the former logo page).
  return (
    <div className="m-4 md:mx-10 lg:mx-12">
      {(heading || !categoryHeading) && <h1 className="sr-only">{heading ?? `${category.name} – Werke von Mehmet Bostanci`}</h1>}
      <div className="md:flex md:gap-12">
        <div>
          {categoryHeading && (
            <CategoryHeading
              className="mb-4 text-xl font-bold tracking-wide sm:text-2xl md:mb-6 md:font-serif"
              dangerouslySetInnerHTML={{ __html: categoryHeading }}
            />
          )}
          <div
            className="cms-content dropcap-small text-justify leading-relaxed text-gray-800 sm:[&>p:not(:first-of-type)]:text-lg [&_a]:text-blue-600 [&_a]:underline [&_a]:transition-colors [&_a]:duration-300 [&_a:hover]:text-blue-800 [&>*+*]:mt-4 sm:[&>*+*]:mt-6"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </div>

        <div className="mt-6 flex justify-end sm:mt-8 md:mt-0">
          <div className="overflow-hidden shadow-lg">
            <h2 className="mt-4 text-center text-xl font-semibold sm:text-2xl md:font-serif">
              {category.name} Portfolio
            </h2>
            <Gallery groups={titledGroups} basePath={basePath} galleryTitle={galleryTitle} />
          </div>
        </div>
      </div>
    </div>
  );
}
