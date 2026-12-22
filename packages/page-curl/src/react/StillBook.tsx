// The still Book: what the curl shows at a number of Pages shown, drawn by the DOM from the shader's own frame and
// colour inputs (fitPage, coverWidth, COVER_CORNERS, COVER_SPINE, DEFAULTS' see-through, the Board and its spine band).
// No three.js, so a host can show it before the curl's code is in; inline styles only, so page-curl ships no CSS.

import { useId, type CSSProperties, type ReactNode } from 'react';
import { DEFAULTS } from '../core/config';
import { COVER_CORNERS, COVER_SPINE, coverWidth, fillsPage, fitPage, openAt, type Box } from '../core/frame';
import { pickForDevice, type PageSource } from '../core/pick';

export type StillBookProps = {
  /** Page images in order, Cover first, as the curl takes them: the same copy is picked, so it comes from the cache. */
  pages: PageSource[];
  /** Each Page's blur placeholder (a data URL), shown until its image is in. */
  blurs?: string[];
  /** The Pages shown: 0 = the Cover, the page count = the End card. */
  shown: number;
  spread: boolean;
  /** The box the Book is fitted in, as the curl's canvas. */
  box: Box;
  /** A Page's width / height, as the curl's `aspect`. */
  aspect: number;
  /** The Cover's width / height, as the curl's `coverAspect`. */
  coverAspect: number;
  /** The Board's colour, as the curl's `board`. */
  board: string;
  /** The band along the Cover's spine, as the curl's `spine`. */
  spine?: { colour: string; width: number };
  /** The End card, as the curl's `end`. */
  end: ReactNode;
};

/** The Board's and the endpaper's faint grain (the curl draws its own, shaders.ts). */
const GRAIN = `url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .07 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")`;

/** The Board's outer corners, CSS px: the Cover's outer ones. */
const ROUND = COVER_CORNERS[1];

const half: CSSProperties = { width: '100%', height: '100%' };
const image: CSSProperties = { display: 'block', ...half, backgroundSize: 'cover' };

/** A linear-light value (0–1) as an sRGB channel (0–255). */
const srgb = (v: number) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));

/**
 * A Page seen through its Sheet, mirrored, as the curl's shader draws it: `mix(page, white, backWhite) × (1 − backShade)`
 * in linear light, here by an SVG filter, which computes in linear light too (an sRGB opacity did not match, #188).
 * Round a Page that does not fill its half, the shader's white through the same mix: `1 − backShade`. The filter's id
 * is its own: a host may keep several still Books mounted.
 */
function SeeThrough({ children }: { children: (filter: CSSProperties) => ReactNode }) {
  const id = useId();
  const { backWhite: white, backShade: shade } = DEFAULTS;
  const fn = { type: 'linear', slope: (1 - white) * (1 - shade), intercept: white * (1 - shade) } as const;
  const paper = srgb(1 - shade);
  return (
    <div className="see-through" style={{ ...half, background: `rgb(${paper} ${paper} ${paper})` }}>
      <svg aria-hidden width="0" height="0" style={{ position: 'absolute' }}>
        <filter id={id} colorInterpolationFilters="linearRGB">
          <feComponentTransfer>
            <feFuncR {...fn} />
            <feFuncG {...fn} />
            <feFuncB {...fn} />
          </feComponentTransfer>
        </filter>
      </svg>
      {children({ scale: '-1 1', filter: `url(#${id})` })}
    </div>
  );
}

/**
 * The Book at `shown` Pages shown, placed in `box` as the curl places it: its root (`.face-board`) is the Board's
 * outline, the Pages (`.cube-page`) inside it, the Cover (`.face-cover`) the front Board.
 */
export function StillBook({
  pages,
  blurs,
  shown,
  spread,
  box,
  aspect,
  coverAspect,
  board,
  spine,
  end,
}: StillBookProps) {
  const count = pages.length;
  const { left, right, seeThrough } = openAt(shown, count, spread);
  const { w, h, x, y, board: edge, pageW, pageLong } = fitPage(aspect, box, spread);
  const copy = (i: number) => {
    const p = pages[i]!;
    return typeof p === 'string' ? { w: 0, h: 0, url: p } : pickForDevice(p, pageLong);
  };
  // the Cover: as tall as the Board's outline, the whole image across from the spine (#198), never short of the Board (#295)
  const coverW = coverWidth(h, edge, coverAspect, pageW);
  // a Page as the curl's texture draws it: stretched when it has the Page's shape, else fitted inside
  const fit = (i: number): CSSProperties['objectFit'] => {
    const v = typeof pages[i] === 'string' ? undefined : pages[i]![0];
    return v?.w && fillsPage(v.w / v.h, pageW / h) ? 'fill' : 'contain';
  };
  const blur = (i: number) => (blurs?.[i] ? `url(${blurs[i]})` : undefined);
  const page = (i: number, style?: CSSProperties) =>
    i < count ? (
      <img src={copy(i).url} alt="" style={{ ...image, backgroundImage: blur(i), objectFit: fit(i), ...style }} />
    ) : (
      <div style={half}>{end}</div>
    );
  // the Board's outline: the right half of a Spread until the Cover is turned (its back is the left half's Board, as
  // wide as the right one, #207)
  const from = !spread ? x : left === null ? x + w / 2 : x - edge;
  const outline = { left: from, top: y - edge, width: x + w + edge - from, height: h + 2 * edge };
  // the Board in the Cover's colour, and in its spine band's either side of the spine, as the curl draws it (#208)
  const at = (spread ? x + w / 2 : x) - from;
  const band = spine && { from: at - spine.width * coverW, to: at + spine.width * coverW };
  const colour = band
    ? `linear-gradient(to right, ${board} ${band.from}px, ${spine.colour} ${band.from}px ${band.to}px, ${board} ${band.to}px)`
    : board;
  const [inner, outer] = COVER_CORNERS;
  return (
    <div
      className="face-board"
      data-spread={(spread && left !== null) || undefined}
      style={{
        position: 'absolute',
        ...outline,
        background: `${GRAIN}, ${colour}`,
        // none at the spine, as the curl draws it; a Spread's outer corners on both sides
        borderRadius: spread && left !== null ? ROUND : `0 ${ROUND}px ${ROUND}px 0`,
      }}
    >
      <div
        className="cube-page"
        style={{
          position: 'absolute',
          display: 'grid',
          gridAutoFlow: 'column',
          gridAutoColumns: 'minmax(0, 1fr)', // equal halves, whatever is in them: the End card's padding must not widen it
          gridTemplateRows: '100%', // the Page's height, not the image's: an auto row is a fraction of a px more (#187)
          width: w,
          height: h,
          left: x - from,
          top: edge,
        }}
      >
        {spread &&
          (left === null ? (
            <div style={half} />
          ) : seeThrough ? (
            <SeeThrough>{(filter) => page(left, filter)}</SeeThrough>
          ) : (
            page(left)
          ))}
        {right === 0 ? (
          // the Cover is the front Board, the object the Shelf shows: hard-cover corners and a spine edge
          <span
            className="face-cover"
            style={{
              position: 'absolute',
              overflow: 'hidden',
              borderRadius: `${inner}px ${outer}px ${outer}px ${inner}px`,
              left: from - x,
              top: -edge,
              width: coverW,
              height: outline.height,
            }}
          >
            <img src={copy(0).url} alt="" style={{ ...image, backgroundImage: blur(0), objectFit: 'cover' }} />
            <span
              style={{
                position: 'absolute',
                inset: '0 auto 0 0',
                width: COVER_SPINE,
                background: 'linear-gradient(90deg, rgb(0 0 0 / 0.22), rgb(255 255 255 / 0.18) 55%, rgb(0 0 0 / 0.08))',
                pointerEvents: 'none',
              }}
            />
          </span>
        ) : (
          page(right)
        )}
      </div>
    </div>
  );
}
