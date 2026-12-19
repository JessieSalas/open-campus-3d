# Sunnyvale · attribution and changes

The independent reconstruction, the associated imagery, daylight and Gaussian variants, meshes, paths and renderings use the [Creative Commons Attribution-ShareAlike 4.0 International license](https://creativecommons.org/licenses/by-sa/4.0/). No affiliation with the museum or photographer is implied. These inputs represent several years.

* Yngvadottir, [Murphy House, Sunnyvale](https://commons.wikimedia.org/wiki/File:Murphy_House,_Sunnyvale.jpg), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Original under the same license. Camera registration, lens correction, occlusion selection, reference-guided AI images, projected color and relighting.
* Jitze Couperus, [Founder's House](https://www.flickr.com/photos/jitze1942/4032974773/) and [Old Orchard Barn](https://www.flickr.com/photos/jitze1942/4032981649/), [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). Perspective fits, masked re-projection and lighting changes. The former also informed AI images.
* John Loo, [Barn](https://www.flickr.com/photos/johnloo/3071587193/), [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). Perspective fit, masked re-projection, AI material references and lighting changes. [Sprinkler](https://www.flickr.com/photos/johnloo/3534323995/) is a separate diagnostic for the orchard building and contributes no projected pixels.
* USGS 3D Elevation Program, Santa Clara, 2020 airborne measurements, and USDA Farm Service Agency NAIP California, 2022 aerial color. Local coordinates, class filtering and interpolation are described in the reconstruction code. Map context from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
* The Sunnyvale Historical Society and other publicly visible photos provided geometric constraints and diagnostics only. No training textures use these photos. URLs, observation roles and caveats appear in the separate measurement ledger.
* The original 29 generated views were made with OpenAI image generation from fixed geometric renders and selected source images. Geometry, vegetation, sky, materials, weathering and visibility in the result are reconstructions, not photographic evidence of current conditions.
* John Loo, [Trees Have Eyes](https://www.flickr.com/photos/johnloo/3072425528/), [Barren](https://www.flickr.com/photos/johnloo/5336348867/), [Plowed](https://www.flickr.com/photos/johnloo/6781700246/) and [Spring Time](https://www.flickr.com/photos/johnloo/8566576808/), [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). The orchard exhibit crops and arranges these four works alongside both photographs by Jitze Couperus credited above. Wood grain, branch silhouettes and the model's tree profiles also draw on the orchard works. These six photographs appear in three illustrative panels. They do not transcribe the museum labels.
* Greg Zaal and Jarod Guest, [Qwantani Noon Pure Sky](https://polyhaven.com/a/qwantani_noon_puresky), Poly Haven, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Oriented, resampled and tone mapped as an illumination example. Dates and directions are chosen design settings.
* The Afterlight research process generated 243 further Sunnyvale source assets with OpenAI image generation. Some test alternatives were discarded. The daylight player uses 112 warped proposals and the winter reconstruction uses an 80-view pass before Gaussian training. The model predicts missing appearance. Synthetic pixels, signage, foliage, reflections and shadows should never be treated as measurements.
* For the comparative camera study only, Damjan Cvetkov Dimitrov, [Sunnyvale Heritage Park Museum](https://superspl.at/scene/d5d397aa), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The earlier route design and alignment used the reference environment. Renderings in the comparative study use new cameras and a constant background. Neither the reference point file nor reference renders are training targets for the two Afterlight reconstructions.

Code has its own licensing. Original inputs retain their original terms. Include attribution and describe changes in any redistribution, including derivatives of geometry and textures.


## Sightlines revision

The new winter light probe uses Greg Zaal and Jarod Guest, [Kloofendal 38d Partly Cloudy (Pure Sky)](https://polyhaven.com/a/kloofendal_38d_partly_cloudy_puresky), [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Angular resampling, exposure adjustment, and tone mapping. It is example weather. The earlier Qwantani environment and both earlier players mentioned above describe the source release. The on-site field is for comparison only.


## Orchard barn

Rebuilt the siding from the calibrated component model. [John Loo, Barn](https://www.flickr.com/photos/johnloo/3071587193/) and [Jitze Couperus, Old Orchard Barn](https://www.flickr.com/photos/jitze1942/4032981649/) are [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). Upper and left cladding use masked rectification and color blending. Lower and unseen boards use inferred wood grain resampled from those photographs. Roof and hardware finishes are approximate. These historical views constrain the silhouette and openings but cannot establish the current condition of the barn.
* The Range layer reprocesses the same 2020 USGS 3DEP Santa Clara survey and 2022 USDA NAIP colors. Return number and echo count inform the size of finite foliage patches. Stem linkage, bark, foliage appearance and lighting are model estimates under the scene license.

* Additional visibility and color estimates from geometry-guided OpenAI image generation and Depth Anything 3. Foliage centers trace back to 2020 USGS points. Patches inherit the scene license.
