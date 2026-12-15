# Scripture and study data

The four editions were downloaded as verse-per-line archives from eBible.org and converted to JSON by book, chapter, and verse number. Empty verse entries were omitted and nonempty wording was retained. Each edition contains 66 books and 1,189 chapters. Verse numbers and counts follow each edition.

- [World English Bible, 66-book edition (WEB)](https://ebible.org/bible/details.php?id=engwebp). Public domain. World English Bible is a trademark of eBible.org.
- [Berean Standard Bible (BSB)](https://ebible.org/bible/details.php?id=engbsb). Public domain. BSB Publishing, LLC.
- [King James Version (KJV)](https://ebible.org/bible/details.php?id=eng-kjv2006). Standardized 1769 text, courtesy of Crosswire Bible Society and eBible.org. Public domain outside the UK. See the source notice on UK printing rights.
- [American Standard Version (ASV)](https://ebible.org/bible/details.php?id=eng-asv). Public domain.

[`references.json`](references.json) adapts the [OpenBible.info cross-reference dataset](https://www.openbible.info/labs/cross-references/) snapshot dated December 14, 2026, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The app bundles up to eight references per verse, ranked by votes. Only references within the 66 bundled books are included. Reference labels were converted to the app’s book codes and vote counts were dropped.
