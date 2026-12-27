// Single feature-flag file for Solvenation.
// Pages and actions that rely on real builder, funder, or completed-fix data stay hidden
// until real data exists.

export const FEATURES = {
  /** Navigation visibility */
  fixedPageInNav: false,
  communityPageInNav: false,
  builderPageInNav: false,
  funderPageInNav: false,
  checkerPageInNav: false,
  /** Local jobs page (data from the jobs module: data/live/jobs.json) */
  jobsPageInNav: true,

  /** Interactive flows that are not live yet */
  fundingLive: false,
  applicationsLive: false,
  meTooLive: false,
  accountsLive: false,

  /** Dev-only role switcher (hidden on public live site) */
  devRoleSwitcher: false,
} as const;
