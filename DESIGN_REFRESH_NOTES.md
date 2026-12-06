# HCCMS Premium Interface Refresh

This refresh adapts the visual language of the supplied GNAT event website to HCCMS as a church operations product.

## Visual system
- Deep forest-green navigation with subtle radial lighting
- Warm gold brand mark and restrained gold highlights
- Soft ivory/grey application canvas and white elevated surfaces
- Larger typography, generous spacing, rounded surfaces and subtle hover elevation
- Active navigation states and clearer workspace grouping
- Premium dashboard hero with organisation/branch context
- Responsive sidebar and sticky translucent top bar

## Files updated
- `src/app/globals.css`
- `src/components/sidebar.tsx`
- `src/app/(dashboard)/layout.tsx`
- `src/app/(dashboard)/dashboard/page.tsx`

No database schema or business logic was changed as part of this visual refresh.

## Apply
1. Back up your current working HCCMS project.
2. Extract this archive.
3. Copy/merge the included `hccms/` project into your working project, replacing the matching files.
4. Keep your existing `.env.local` and do not overwrite secrets.
5. Run `npm run typecheck` and `npm run build` locally.
