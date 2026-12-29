const basePath = process.env.NEXT_PUBLIC_RPINSIGHT_BASE_PATH ?? ''

// Next prefixes its own bundles, but public files need the repository path too.
export function asset(path: `/${string}`) {
  return basePath + path
}
