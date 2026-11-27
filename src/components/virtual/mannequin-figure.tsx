/**
 * Neutral, faceless display mannequin drawn in the 400×1000 stage coordinate system.
 * Front and back share the silhouette; the back adds a spine and shoulder-blade contour.
 */

const mirror = (d: string) =>
  d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x, y) => `${400 - Number(x)} ${y}`)

const TORSO =
  "M182 150 C181 172 156 180 126 186 C106 191 99 212 104 236 C110 262 120 292 125 332 C130 372 141 396 143 420 C141 450 121 470 117 500 L283 500 C279 470 259 450 257 420 C259 396 270 372 275 332 C280 292 290 262 296 236 C301 212 294 191 274 186 C244 180 219 172 218 150 Z"
const ARM_L =
  "M118 190 C100 198 92 226 92 262 C91 324 86 398 84 452 C82 498 83 540 86 582 L109 583 C111 541 113 500 116 454 C120 402 126 336 129 272 C131 240 130 210 118 190 Z"
const HAND_L = "M86 580 C78 600 78 628 88 646 C96 658 108 652 110 636 C112 618 111 598 109 582 Z"
const LEG_L =
  "M117 496 C112 566 124 642 134 704 C142 764 145 826 149 902 L187 904 C188 840 190 772 192 704 C194 642 197 584 200 548 L200 496 Z"
const FOOT_L = "M149 900 C145 924 139 946 148 955 C164 964 186 961 190 952 C193 936 189 916 187 902 Z"

export function MannequinFigure({ view }: { view: "front" | "back" }) {
  return (
    <g aria-hidden>
      <defs>
        <linearGradient id="mq-skin" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#D8D0C3" />
          <stop offset="0.45" stopColor="#ECE6DC" />
          <stop offset="0.6" stopColor="#EDE7DD" />
          <stop offset="1" stopColor="#D3CABC" />
        </linearGradient>
        <radialGradient id="mq-light" cx="0.42" cy="0.28" r="0.7">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="mq-floor" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#101522" stopOpacity="0.18" />
          <stop offset="1" stopColor="#101522" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* floor shadow + stand */}
      <ellipse cx="200" cy="962" rx="130" ry="18" fill="url(#mq-floor)" />
      <rect x="197" y="930" width="6" height="34" rx="3" fill="#B9AF9F" />
      <ellipse cx="200" cy="966" rx="54" ry="7" fill="#C9C0B2" />

      <g fill="url(#mq-skin)" stroke="#BFB5A6" strokeWidth="1">
        <path d={LEG_L} />
        <path d={mirror(LEG_L)} />
        <path d={FOOT_L} />
        <path d={mirror(FOOT_L)} />
        <path d={ARM_L} />
        <path d={mirror(ARM_L)} />
        <path d={HAND_L} />
        <path d={mirror(HAND_L)} />
        <path d={TORSO} />
        {/* neck */}
        <path d="M181 118 L219 118 L220 160 C212 166 188 166 180 160 Z" />
        {/* head */}
        <ellipse cx="200" cy="72" rx="44" ry="56" />
      </g>

      {/* mannequin seams & contours */}
      <g fill="none" stroke="#B3A897" strokeWidth="1.2" strokeLinecap="round" opacity="0.7">
        <path d="M143 420 C175 430 225 430 257 420" />
        <path d="M86 582 L109 583 M291 583 L314 582" />
        {view === "front" ? (
          <>
            <path d="M160 196 C176 204 190 204 198 200 M202 200 C210 204 224 204 240 196" />
            <path d="M200 236 L200 400" opacity="0.35" />
            <path d="M200 500 L200 548" />
          </>
        ) : (
          <>
            <path d="M200 160 C198 260 202 340 200 420" />
            <path d="M150 232 C160 268 178 282 190 280 M250 232 C240 268 222 282 210 280" />
            <path d="M156 496 C176 520 196 520 200 500 C204 520 224 520 244 496" opacity="0.6" />
            <path d="M178 128 C190 134 210 134 222 128" />
          </>
        )}
      </g>

      {/* soft studio light */}
      <g fill="url(#mq-light)" style={{ mixBlendMode: "soft-light" }}>
        <path d={TORSO} />
        <ellipse cx="200" cy="72" rx="44" ry="56" />
      </g>
    </g>
  )
}
