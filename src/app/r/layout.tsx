/** The reviewer's pages: no owner navigation, just the content. */
export default function ReviewLayout({ children }: LayoutProps<"/r">) {
  return <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 md:py-12">{children}</main>;
}
