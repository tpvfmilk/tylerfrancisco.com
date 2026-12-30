---
kind: "entry"
title: "Home sweet home(lab)"
description: "A 12U server rack in 2020 T-slot, built around parts I already had. Modeled in Rhino by Claude."
date: 2026-12-29
published_at: "2026-12-30T03:28:40.537Z"
topics: ["3D, printing and builds"]
build: "In progress"
what_i_used:
  - { name: "Rhino" }
  - { name: "2020 aluminum T-slot extrusion (6 mm slot)" }
  - { name: "3D printer frame kit (2040 and 2020 extrusions, two support rods)" }
  - { name: "Vertical rack rails (12U, 12-24 tapped)" }
  - { name: "Interior L brackets for 2020 T-slot" }
  - { name: "M5 drop-in T-nuts" }
  - { name: "Flat corner braces" }
  - { name: "2\" double-brake plate casters" }
photos:
  - { src: "/photos/posts/home-sweet-home-lab/1.webp", alt: "The rack frame, assembled, with black posts and front bars, clear side bars, and the patch panel and switch mounted at the top front.", caption: "The frame, with the patch panel and the switch in. The plywood isn't on yet." }
  - { src: "/photos/posts/home-sweet-home-lab/2.webp", alt: "Black aluminum extrusions lined up on a table, with factory holes near their ends.", caption: "Extrusions from the printer frame kit, with their factory holes." }
  - { src: "/photos/posts/home-sweet-home-lab/3.webp", alt: "Render of the bare rack frame: four posts, a full-width front bar at top and bottom, side bars, a crossbar at the back, two rods in an X, rack rails, a plywood bottom shelf and casters.", caption: "The frame as modeled, before the plywood top. The rails ended up a little higher than this." }
  - { src: "/photos/posts/home-sweet-home-lab/4.webp", alt: "Exploded view of the rack with each bar lettered A to F, plus the plywood, rails, rods, brackets and casters.", caption: "A is the front bars (524 mm), B the side bars (500), C the posts (660.4), D the back bars and the crossbar (484), E the middle side bars (440) and F the shelf bar (480)." }
  - { src: "/photos/posts/home-sweet-home-lab/5.webp", alt: "A screwdriver tightening a small set screw into an interior bracket where a black post meets a black bar.", caption: "The interior brackets sit in the slots and lock with set screws." }
  - { src: "/photos/posts/home-sweet-home-lab/6.webp", alt: "Outside of a base corner with two black flat braces and an orange caster with an on/off brake pedal.", caption: "A finished base corner, with the flat braces and a caster." }
  - { src: "/photos/posts/home-sweet-home-lab/7.webp", alt: "Threaded ball end of a black support rod fixed to a clear bar.", caption: "One end of a support rod. The thread sets the length." }
  - { src: "/photos/posts/home-sweet-home-lab/8.webp", alt: "The patch panel seen straight on, held between the two front posts by a screw in each slotted ear.", caption: "The patch panel between the posts during assembly." }
  - { src: "/photos/posts/home-sweet-home-lab/9.webp", alt: "Patch panel and switch screwed to the rack rail through slotted ears, set back between the black posts.", caption: "The patch panel and the switch in the rails, screwed through the slots in their ears." }
---

It started with wanting a NAS. I wanted my files off cloud storage, partly for privacy in the day and age of AI, and partly so I can edit photos and video directly on the NAS. From there it grew into a full homelab, and all of it needed somewhere to live.

This post is only about the rack. The equipment gets its own.

<figure class="inline-photo"><img src="/photos/posts/home-sweet-home-lab/1.webp" alt="The rack frame, assembled, with black posts and front bars, clear side bars, and the patch panel and switch mounted at the top front." loading="lazy" /><figcaption>The frame, with the patch panel and the switch in. The plywood isn&#39;t on yet.</figcaption></figure>

## Nineteen versions

I wanted the cheapest frame that would hold everything: a 19" rack in aluminum T-slot, bolted together, with no drilling and no tapping. For a while I also held it to zero cuts, using only pre-cut lengths.

It began as a 6U and a 10U version, picked up a 14U, and ended at 12U. I also looked at skipping the rack rails and screwing the gear's ears straight into the slots. That needed front bars of about 468 mm, not the 500 mm stock length I wanted, and even then it left about 1 mm of clearance. I kept the rails.

Some of the versions were me changing my mind. I cut the height down to just fit the rails because it felt too tall, then took it back up. I ran the front and back bars out past the posts, then took the overhang off again.


## What it's made from

I had sixteen lengths of 2020 lying around from another project, eight at 500 mm and eight at 600 mm. Then I received a frame kit for a 3D printer, with black 2040 and 2020 extrusions and a pair of support rods. I redesigned the whole rack around what I had.

<figure class="inline-photo"><img src="/photos/posts/home-sweet-home-lab/2.webp" alt="Black aluminum extrusions lined up on a table, with factory holes near their ends." loading="lazy" /><figcaption>Extrusions from the printer frame kit, with their factory holes.</figcaption></figure>

I also measured my own 2020 wrong, twice, and the cut list changed each time.

## The model

I did almost none of the modeling myself. The most I did was sketch a bar in Rhino to show what I meant. Claude made every edit across the nineteen versions. It wrote a Python script that builds the whole rack in Rhino from a few inputs (U height, bar lengths, variant), so a change means rerunning the script, and a second script that clash-checks the result, testing the parts against each other for overlaps.

<figure class="inline-photo"><img src="/photos/posts/home-sweet-home-lab/3.webp" alt="Render of the bare rack frame: four posts, a full-width front bar at top and bottom, side bars, a crossbar at the back, two rods in an X, rack rails, a plywood bottom shelf and casters." loading="lazy" /><figcaption>The frame as modeled, before the plywood top. The rails ended up a little higher than this.</figcaption></figure>

## How it goes together

The four posts are 2040 from the printer kit, 660.4 mm long and uncut. Their wide side runs front to back, because that's the way hanging gear bends them. The front bars are the kit's black 2020, trimmed to 524 mm. They run the full width, so from straight on the front is all black.

The rest is my own 2020. The 500 mm side bars go in uncut. The back bars, the middle side bars, the crossbar and the bar under the bottom shelf are cut to fit. The frame comes out at 524 mm wide, 520 mm deep and 700.4 mm tall, or 791.8 mm with the plywood top and the casters.

<figure class="inline-photo"><img src="/photos/posts/home-sweet-home-lab/4.webp" alt="Exploded view of the rack with each bar lettered A to F, plus the plywood, rails, rods, brackets and casters." loading="lazy" /><figcaption>A is the front bars (524 mm), B the side bars (500), C the posts (660.4), D the back bars and the crossbar (484), E the middle side bars (440) and F the shelf bar (480).</figcaption></figure>

Twenty-eight interior brackets and sixteen flat braces hold the joints.

<figure class="inline-photo"><img src="/photos/posts/home-sweet-home-lab/5.webp" alt="A screwdriver tightening a small set screw into an interior bracket where a black post meets a black bar." loading="lazy" /><figcaption>The interior brackets sit in the slots and lock with set screws.</figcaption></figure>

The rack rolls on four 2" plate casters with a brake that locks both the wheel and the swivel. They're bolted under the base corners, so the caster plates brace those corners too.

<figure class="inline-photo"><img src="/photos/posts/home-sweet-home-lab/6.webp" alt="Outside of a base corner with two black flat braces and an orange caster with an on/off brake pedal." loading="lazy" /><figcaption>A finished base corner, with the flat braces and a caster.</figcaption></figure>

The kit's two support rods make an X across the back, one on the inside of the frame and one on the outside. Their ends screw in and out, so each rod adjusts by about an inch either way.

<figure class="inline-photo"><img src="/photos/posts/home-sweet-home-lab/7.webp" alt="Threaded ball end of a black support rod fixed to a clear bar." loading="lazy" /><figcaption>One end of a support rod. The thread sets the length.</figcaption></figure>

The 12U rails bolt to the back slot of the front posts, so whatever goes in sits 8.5 mm behind the front of the frame. Rack ears have to fit between the posts, so the posts are 484 mm apart, and that puts the rail holes 468 mm apart. EIA-310, the 19-inch rack standard, calls for 465.1 mm. The slots in the ears take up the difference, about 1.5 mm a side. A patch panel and a switch have both gone in.

<figure class="inline-photo"><img src="/photos/posts/home-sweet-home-lab/8.webp" alt="The patch panel seen straight on, held between the two front posts by a screw in each slotted ear." loading="lazy" /><figcaption>The patch panel between the posts during assembly.</figcaption></figure>

<figure class="inline-photo"><img src="/photos/posts/home-sweet-home-lab/9.webp" alt="Patch panel and switch screwed to the rack rail through slotted ears, set back between the black posts." loading="lazy" /><figcaption>The patch panel and the switch in the rails, screwed through the slots in their ears.</figcaption></figure>

The NAS will be too deep and heavy to hang from the rails alone, so its back end gets a crossbar between the two middle side bars.

The full parts list is in the [bill of materials](https://tylerfrancisco.com/resources/) on the Resources page.

## What I'd try next

What's left on the rack itself is the plywood, a top and a bottom shelf, both 18 mm. After that it's the equipment.

To be continued...
