import { useState } from 'react';

const STOPS = [
  {
    label: 'Send',
    title: 'You send a photo.',
    text: 'Your phone turns the picture into bits: a long string of tiny yes-or-no answers. The picture might start on Wi-Fi, but much of its trip can happen inside glass.',
  },
  {
    label: 'Turn into light',
    title: 'A laser carries the bits.',
    text: 'At the network, a box called a transponder turns those bits into changes in laser light. Several colors of light can share one fiber, like lanes on a road.',
  },
  {
    label: 'Cross the distance',
    title: 'Light travels through glass.',
    text: 'The glass strand is called optical fiber. Light gets weaker along the way. An amplifier boosts it. On some long trips, a regenerator reads the bits and sends them out again as a fresh signal.',
  },
  {
    label: 'Arrive',
    title: 'The photo comes back.',
    text: 'A receiver turns the light back into bits. They can travel on to your friend’s phone, where they become the picture you sent.',
  },
];

const PHOTO = `${import.meta.env.BASE_URL}story/photo.jpg`;

export function OpticalStory() {
  const [stop, setStop] = useState(0);
  const current = STOPS[stop]!;

  return (
    <>
      <header className="story-hero">
        <h1 aria-label="How a photo becomes light">
          <span>How a photo</span>
          <img src={PHOTO} width="720" height="480" alt="" fetchPriority="high" />
          <span>becomes light</span>
        </h1>
        <div className="story-hero-end">
          <p>Follow a photo through a fiber network. Then see what it costs to connect two places.</p>
          <a className="story-action" href="#journey">Follow the photo ↓</a>
        </div>
      </header>

      <nav className="story-nav" aria-label="Optical guide chapters">
        <a href="#journey">The journey</a>
        <a href="#route">Route budget</a>
        <a href="#vendors">Vendor comparison</a>
        <a href="#ciena">Inside Ciena</a>
        <a href="#developments">Latest developments</a>
        <a href="#maryland-dc">Maryland &amp; D.C.</a>
      </nav>

      <section className="story-journey" id="journey" aria-labelledby="journey-title">
        <h2 id="journey-title">From phone to fiber</h2>
        <div className="story-stage">
          <div className="story-stage-copy" aria-live="polite" aria-atomic="true">
            <h3>{current.title}</h3>
            <p>{current.text}</p>
          </div>
          <div className="story-stage-art" data-stop={stop} aria-hidden="true">
            <div className="story-device story-sender">
              <img src={PHOTO} alt="" width="720" height="480" loading="lazy" />
            </div>
            <div className="story-link">
              <span className="story-transponder">Bits → light</span>
              {[0, 1, 2, 3, 4].map((lane) => (
                <span key={lane}><i /></span>
              ))}
              <span className="story-amp">Amp</span>
            </div>
            <div className="story-device story-receiver">
              <img src={PHOTO} alt="" width="720" height="480" loading="lazy" />
            </div>
          </div>
          <div className="story-steps" role="group" aria-label="Photo journey stops">
            {STOPS.map(({ label }, index) => (
              <button type="button" key={label} aria-pressed={index === stop} onClick={() => setStop(index)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <details className="story-disclosure">
          <summary>Read the whole journey</summary>
          <ol>{STOPS.map(({ title, text }) => <li key={title}><strong>{title}</strong> {text}</li>)}</ol>
        </details>
        <p className="story-credit">Sample photo: <a href="https://unsplash.com/photos/X0OoHrPvgXE">Luca Zanon / Unsplash</a>.</p>
      </section>

      <section className="story-physical" aria-labelledby="physical-title">
        <header className="story-section-head">
          <h2 id="physical-title">What the light travels through</h2>
          <p>Many glass strands can fit inside one cable. Crews pull that cable through pipes under streets to connect buildings.</p>
        </header>
        <div className="story-photos">
          <figure>
            <img src={`${import.meta.env.BASE_URL}story/fiber.jpg`} width="960" height="248" loading="lazy"
              alt="A cut-open fiber cable with bundles of hair-thin strands inside colored sleeves" />
            <figcaption>
              <strong>Inside a fiber cable.</strong> The colored sleeves group strands so crews can tell them apart.
              {' '}<a href="https://commons.wikimedia.org/wiki/File:RibbonCutout1.jpg">Photo by Infestor</a> (<a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>).
            </figcaption>
          </figure>
          <figure>
            <img src={`${import.meta.env.BASE_URL}story/installation.jpg`} width="960" height="637" loading="lazy"
              alt="Workers feed a coil of fiber cable into a manhole on a Manhattan street at night" />
            <figcaption>
              <strong>Putting fiber under a street.</strong> An installation crew at work in Manhattan.
              {' '}<a href="https://commons.wikimedia.org/wiki/File:Stealth_Fiber_Crew_installing_fiber_cable_underneath_the_streets_of_Manhattan.jpg">Photo by Stealth Communications</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>).
            </figcaption>
          </figure>
        </div>
      </section>
    </>
  );
}
