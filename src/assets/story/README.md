# Story illustrations

The user supplied and explicitly authorized these five opening-story images on November 25, 2026. They were moved unchanged from Downloads into this project. This approval covers these supplied story illustrations only. No image generation, retouching, cropping, or recompression was performed during integration.

The opening appears before Stage 1 for a new profile. The shared view in `src/ui/screens/views/story-pages.js` imports the PNG URLs through Vite in page order. By explicit user request, the opening now fills the viewport with `object-fit: cover`, preserving aspect ratio while cropping edges as needed for the viewport; the original files remain unchanged. Pages 1–2 are 2:1 and pages 3–5 are approximately 16:9. Narrative text and accessible image descriptions stay in the existing localized `COPY.story.opening` catalog. The opening uses outlined white cinematic subtitles with a cosmetic typewriter reveal and lower-corner previous/next arrows. The Chapter 1 interlude also uses supplied illustrations and the same cinematic presentation; the ending also uses supplied illustrations and the same cinematic presentation.

| Opening page | Project file | Supplied filename | Dimensions | SHA-256 |
| --- | --- | --- | --- | --- |
| 1 | `opening/page-01.png` | Capítulo 1 - Página 1.png | 1774 × 887 | `f4c9cfb2c92d80c21ccbd0b969838d78c0a7cbda2a8e4a90b0649582d4a8dd0a` |
| 2 | `opening/page-02.png` | Capítulo 1 - Página 2.png | 1774 × 887 | `2f6077e8b16d9b46ecf3831168f13a6d420f8b44e36fbf05b68471172523f8ee` |
| 3 | `opening/page-03.png` | Capítulo 1 - Página 3.png | 1672 × 941 | `0278c8f4d0c369f8ce535afd43637265df059445139ca2b0cae2e112f5a7ffa3` |
| 4 | `opening/page-04.png` | Capítulo 1 - Página 4.png | 1672 × 941 | `ce50ac8f103542e6a37a68d125733d1560d82c090966a4a27dd386d6cb607e3f` |
| 5 | `opening/page-05.png` | Capítulo 1 - Página 5.png | 1672 × 941 | `15137a9d009789a2927b1e97042bdc07e1c2fdfeda4922179996a68747241f96` |

## Chapter 1 interlude / Chapter 2 introduction

The user supplied and authorized these five illustrations on November 25, 2026. They were copied unchanged from Downloads; the source files remain there. They introduce Chapter 2 after The Clockwork Keep (Stage 10), following saved completion, portal departure, and explicit victory confirmation. They never play on entry to Stage 10. `storySet: 'chapterInterlude'` imports them through Vite in page order; `COPY.story.chapterOne` supplies the existing localized captions and accessible descriptions.

The interlude now shares the opening's full-screen image, outlined white subtitle, grapheme reveal, image-click-to-reveal behavior, and previous/next corner arrows. `FLOW.openingPages.charactersPerSecond` controls their shared reveal rate. Reduced motion shows full captions immediately; hidden tabs and curtain handoffs suspend reveal. Previous never marks the chapter seen. Esc/controller Back still exits to the title, an unfinished first viewing resumes at page one, and only final-page confirmation marks `chapterInterludeSeen` and loads The Moonlit Terrace (Stage 11) behind the curtain. This interlude does not change ending flags; the ending now shares the same cinematic presentation.

| Interlude page | Project file | Supplied filename | Dimensions | SHA-256 |
| --- | --- | --- | --- | --- |
| 1 | `chapter-interlude/page-01.png` | Capítulo 2 - Página 1.png | 1672 × 941 | `87e1c11263e7e23e233652fbe17747bee95f14bbed5e200b8981820e1aace8e0` |
| 2 | `chapter-interlude/page-02.png` | Capítulo 2 - Página 2.png | 1672 × 941 | `e05885fb1b8d555b037ed8093557fd534b0e4f4238db054dd2ec620b492f44ba` |
| 3 | `chapter-interlude/page-03.png` | Capítulo 2 - Página 3.png | 1672 × 941 | `37bab4fdde8dfda4b6eed0fdb42d03b7810d0cbe7bb0223e7df4dfd43a82d967` |
| 4 | `chapter-interlude/page-04.png` | Capítulo 2 - Página 4.png | 1672 × 941 | `c8e63c21d5d610cceacc16ceb2ff7883afe34e5e1d29fe25b5eca0acdf1f5dcf` |
| 5 | `chapter-interlude/page-05.png` | Capítulo 2 - Página 5.png | 1671 × 941 | `d895ee3246c737388502c9dcf2645c7a08dd83035b58e13abb2f7d2fee2f6873` |

## Official ending / Chapter 3

The user supplied and authorized these four final illustrations on November 25, 2026, and explicitly requested removal of their source files from Downloads after import. The PNGs were copied unchanged and their SHA-256 hashes verified against the originals. The four matching source files were removed from Downloads after integration, browser review, and the full repository check passed. No image editing, resizing, or recompression was performed.

`storySet: 'ending'` imports these images through Vite in numeric order after the existing Stage 20 reunion. `FLOW.endingPages.pages` is four, matching the supplied sequence: arrival, first sunlight steps, friendship echoing the cave legend, and the walk without a roof. The second localized caption combines the already-completed hug and first steps; the remaining story beats keep their existing text. English, pt-BR, and es catalogs and accessible descriptions match the four-page order.

All story sets now share full-screen cover images, outlined white subtitles with grapheme reveal, click-to-complete captions, and previous/next corner arrows. Previous never saves viewing flags and is disabled on page one. Esc/controller Back exits to the title, interrupted first viewings resume from page one, and only confirming the final page after revealing its caption saves `finalPagesSeen` and begins the shared summit jump, followed by the curtain and credits. The animated reunion, chapter flags, saved completion, curtain, and credits sequence remain intact.

| Ending page | Project file | Supplied filename | Dimensions | SHA-256 |
| --- | --- | --- | --- | --- |
| 1 | `ending/page-01.png` | Capítulo 3 - Página 1.png | 1671 × 941 | `0a36ec06824775bdff5a074e819d08e98f334f6ac80a6224585344c29e4f84c0` |
| 2 | `ending/page-02.png` | Capítulo 3 - Página 2.png | 1672 × 941 | `2f00179cff653bee23666bd1e7b54b0eebe186b578e96bdcd3d42ce64e7cca8d` |
| 3 | `ending/page-03.png` | Capítulo 3 - Página 3.png | 1672 × 941 | `c137cb3ff5fc43aaadab4adc3fde294752a512a6f9706f2d0ff1829f8cbab9ef` |
| 4 | `ending/page-04.png` | Capítulo 3 - Página 4.png | 1671 × 941 | `e3e8613d62b6916b95b60cd1c952bdbc0b5c60bbc0337d475381a0d671b3b448` |
