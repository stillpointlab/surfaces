// Every word the image preview shows, in one place.

const grouped = (value: number) => value.toLocaleString('en-US');

export const words = {
  empty: 'No image selected.',
  failed: "Couldn't load this image.",
  /** A picture whose header gives a size past the bound: said in place of it. */
  tooLarge: (width: number, height: number) =>
    `This picture is ${grouped(width)} × ${grouped(height)} pixels, ` +
    `${grouped(Math.round((width * height) / 100_000) / 10)} megapixels. The preview shows ` +
    'pictures of up to 100 megapixels, with no side over 65,535 pixels.',
} as const;
