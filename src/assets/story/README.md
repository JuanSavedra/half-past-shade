# Story illustrations

The user supplied and explicitly authorized these five opening-story images on November 25, 2026. They were moved unchanged from Downloads into this project. This approval covers these supplied story illustrations only. No image generation, retouching, cropping, or recompression was performed during integration.

The opening appears before Stage 1 for a new profile. The shared view in `src/ui/screens/views/story-pages.js` imports the PNG URLs through Vite in page order. By explicit user request, the opening now fills the viewport with `object-fit: cover`, preserving aspect ratio while cropping edges as needed for the viewport; the original files remain unchanged. Pages 1–2 are 2:1 and pages 3–5 are approximately 16:9. Narrative text and accessible image descriptions stay in the existing localized `COPY.story.opening` catalog. The opening uses outlined white cinematic subtitles with a cosmetic typewriter reveal and lower-corner previous/next arrows. The Chapter 1 interlude also uses supplied illustrations and the same cinematic presentation; ending art retains its placeholder parchment layout.

| Opening page | Project file | Supplied filename | Dimensions | SHA-256 |
| --- | --- | --- | --- | --- |
| 1 | `opening/page-01.png` | Capítulo 1 - Página 1.png | 1774 × 887 | `f4c9cfb2c92d80c21ccbd0b969838d78c0a7cbda2a8e4a90b0649582d4a8dd0a` |
| 2 | `opening/page-02.png` | Capítulo 1 - Página 2.png | 1774 × 887 | `2f6077e8b16d9b46ecf3831168f13a6d420f8b44e36fbf05b68471172523f8ee` |
| 3 | `opening/page-03.png` | Capítulo 1 - Página 3.png | 1672 × 941 | `0278c8f4d0c369f8ce535afd43637265df059445139ca2b0cae2e112f5a7ffa3` |
| 4 | `opening/page-04.png` | Capítulo 1 - Página 4.png | 1672 × 941 | `ce50ac8f103542e6a37a68d125733d1560d82c090966a4a27dd386d6cb607e3f` |
| 5 | `opening/page-05.png` | Capítulo 1 - Página 5.png | 1672 × 941 | `15137a9d009789a2927b1e97042bdc07e1c2fdfeda4922179996a68747241f96` |

## Chapter 1 interlude / Chapter 2 introduction

The user supplied and authorized these five illustrations on November 25, 2026. They were copied unchanged from Downloads; the source files remain there. They introduce Chapter 2 after The Clockwork Keep (Stage 10), following saved completion, portal departure, and explicit victory confirmation. They never play on entry to Stage 10. `storySet: 'chapterInterlude'` imports them through Vite in page order; `COPY.story.chapterOne` supplies the existing localized captions and accessible descriptions.

The interlude now shares the opening's full-screen image, outlined white subtitle, grapheme reveal, image-click-to-reveal behavior, and previous/next corner arrows. `FLOW.openingPages.charactersPerSecond` controls their shared reveal rate. Reduced motion shows full captions immediately; hidden tabs and curtain handoffs suspend reveal. Previous never marks the chapter seen. Esc/controller Back still exits to the title, an unfinished first viewing resumes at page one, and only final-page confirmation marks `chapterInterludeSeen` and loads The Moonlit Terrace (Stage 11) behind the curtain. Ending flags and ending presentation stay unchanged.

| Interlude page | Project file | Supplied filename | Dimensions | SHA-256 |
| --- | --- | --- | --- | --- |
| 1 | `chapter-interlude/page-01.png` | Capítulo 2 - Página 1.png | 1672 × 941 | `87e1c11263e7e23e233652fbe17747bee95f14bbed5e200b8981820e1aace8e0` |
| 2 | `chapter-interlude/page-02.png` | Capítulo 2 - Página 2.png | 1672 × 941 | `e05885fb1b8d555b037ed8093557fd534b0e4f4238db054dd2ec620b492f44ba` |
| 3 | `chapter-interlude/page-03.png` | Capítulo 2 - Página 3.png | 1672 × 941 | `37bab4fdde8dfda4b6eed0fdb42d03b7810d0cbe7bb0223e7df4dfd43a82d967` |
| 4 | `chapter-interlude/page-04.png` | Capítulo 2 - Página 4.png | 1672 × 941 | `c8e63c21d5d610cceacc16ceb2ff7883afe34e5e1d29fe25b5eca0acdf1f5dcf` |
| 5 | `chapter-interlude/page-05.png` | Capítulo 2 - Página 5.png | 1671 × 941 | `d895ee3246c737388502c9dcf2645c7a08dd83035b58e13abb2f7d2fee2f6873` |
