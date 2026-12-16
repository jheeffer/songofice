// Question bank. ch = chapter id. options[].why = feedback for that choice (elaborative feedback).
// Numeric questions: answer + tol (relative).
export const QUESTIONS = {
  // sound
  s1: { ch: "sound", prompt: "A tone has a frequency of 250 Hz. How long is one period?", options: [
    { text: "4 ms", correct: true, why: "T = 1/f = 1/250 s = 0.004 s." },
    { text: "250 ms", why: "That would be 4 Hz. Period and frequency are inverses: T = 1/f." },
    { text: "0.25 ms", why: "That is 1/4000 s, a 4000 Hz tone." }] },
  s2: { ch: "sound", prompt: "One sound has twice the amplitude of another. How many decibels louder is it?", options: [
    { text: "About 6 dB", correct: true, why: "20·log₁₀(2) = 6.02 dB." },
    { text: "2 dB", why: "Decibels are logarithmic: a factor 2 in amplitude is 20·log₁₀(2) ≈ 6 dB." },
    { text: "About 3 dB", why: "3 dB is a factor 2 in power. Power goes with amplitude squared, so ×2 amplitude is ×4 power, 6 dB." }] },
  s3: { ch: "sound", prompt: "The app's strike detector wants a jump of 12 dB. By what factor must the amplitude grow, roughly?", label: "Factor", answer: 3.98, tol: 0.06,
    explain: "10^(12/20) = 3.98: about four times the amplitude." },
  s4: { ch: "sound", prompt: "A recording at 48,000 samples per second: what is the highest frequency it can contain?", options: [
    { text: "24,000 Hz", correct: true, why: "Half the sample rate (the Nyquist frequency): a wave needs at least two samples per period." },
    { text: "48,000 Hz", why: "You need at least two samples per period to see a wave go up and down, so the limit is half: 24 kHz." },
    { text: "There is no limit", why: "There is: above half the sample rate, tones fold back and pretend to be lower ones (aliasing)." }] },
  // spectrum
  p1: { ch: "spectrum", prompt: "The app takes FFTs of N = 16,384 points at 48,000 samples per second. How far apart are the bins, in Hz?", label: "Bin spacing", unit: "Hz", answer: 2.93, tol: 0.03,
    explain: "48,000 / 16,384 = 2.93 Hz." },
  p2: { ch: "spectrum", prompt: "Why does the app multiply each chunk by a Hann window before the FFT?", options: [
    { text: "To stop the chunk's sudden start and end from smearing a tone across many bins", correct: true, why: "That smearing is leakage. The window fades the chunk in and out, so a pure tone stays a narrow peak." },
    { text: "To make the sound louder", why: "A window only makes the edges quieter. Its job is to reduce leakage." },
    { text: "To remove background noise", why: "Background is handled separately (chapter 4). The window is about the chunk's edges." }] },
  p3: { ch: "spectrum", prompt: "The app's chunks are 4096 samples, zero-padded to 16,384. What does the zero padding do?", options: [
    { text: "It draws the same spectrum with finer steps, so the peak's position can be read more precisely", correct: true, why: "Padding does not add information, so two tones 5 Hz apart stay blurred together. It samples the blurred curve more densely." },
    { text: "It makes the spectrum four times sharper", why: "Sharpness (resolution) is set by the real chunk length: about 48,000/4096 ≈ 12 Hz. Padding only interpolates." },
    { text: "Nothing at all", why: "It does help: the peak can be located between the original bins. The parabola step then refines it further." }] },
  p4: { ch: "spectrum", prompt: "Welch's method averages the spectra of overlapping chunks. What is gained?", options: [
    { text: "A steadier spectrum: random noise averages out while a real tone stays", correct: true },
    { text: "Higher frequency resolution", why: "Resolution comes from chunk length. Averaging trades nothing there; it reduces the random wobble." },
    { text: "Higher frequencies become visible", why: "The highest frequency is fixed by the sample rate." }] },
  // strikes
  k1: { ch: "strikes", prompt: "Why does the app use the 20th percentile of the last second's levels as 'background', not the average?", options: [
    { text: "Strikes and bangs would pull an average up; a low percentile stays at the quiet level", correct: true, why: "Loud moments barely move the 20th percentile." },
    { text: "Percentiles are faster to compute", why: "It actually sorts a list, which is slower. The reason is robustness to loud moments." },
    { text: "Because the minimum would be too high", why: "The minimum is the lowest value, so it can't be too high. It can be too low: one quiet hop would make every small sound look like a big jump." }] },
  k2: { ch: "strikes", prompt: "A sound rises 13 dB above the background, peaks at −50 dBFS, lasts 0.2 s and has a clear tone. With the default settings, is it accepted as a strike?", options: [
    { text: "No", correct: true, why: "Two gates fail: SNR must be at least 15 dB, and the peak must reach −45 dBFS (Normal sensitivity)." },
    { text: "Yes", why: "It starts an event (13 > 12 dB), but an accepted strike also needs SNR ≥ 15 dB and a peak of at least −45 dBFS." }] },
  k3: { ch: "strikes", prompt: "How long is a hop of 512 samples at 48,000 samples per second, in milliseconds?", label: "Hop length", unit: "ms", answer: 10.67, tol: 0.03 },
  // tone
  t1: { ch: "tone", prompt: "A peak is at −40 dB. From half an octave below to half an octave above it (leaving the peak out), the median level is −52 dB. Its prominence?", label: "Prominence", unit: "dB", answer: 12, tol: 0.01 },
  t2: { ch: "tone", prompt: "Why are several strikes combined before a reading is called steady?", options: [
    { text: "The ice's tone repeats from strike to strike; thumps and clicks don't, so adding spectra makes the tone stand out", correct: true },
    { text: "To make the result more precise than the FFT bin width", why: "Precision within one spectrum comes from padding and the parabola. Combining strikes is about picking the right peak." },
    { text: "Because one strike is too quiet to analyse", why: "A single strike is analysed (and shown as provisional). The issue is that its loudest peak is often the wrong one." }] },
  t3: { ch: "tone", prompt: "Five strikes are in the window. The combined tone is 400 Hz. Their own tones: 395, 410, 380, 520, 402 Hz. What share agrees (within 8%)?", options: [
    { text: "4 of 5 (80%)", correct: true, why: "8% of 400 is 32 Hz, so 368–432 Hz agree. Only 520 Hz is out." },
    { text: "3 of 5 (60%)", why: "380 is 5% below 400, within 8%." },
    { text: "5 of 5", why: "520 Hz is 30% above 400." }] },
  t4: { ch: "tone", prompt: "Why is the background spectrum subtracted from a strike's spectrum?", options: [
    { text: "So a steady hum or wind rumble can't be mistaken for the tone", correct: true },
    { text: "To make the strike louder", why: "Subtraction removes what was there anyway; it doesn't amplify." },
    { text: "To remove the impact thump", why: "The thump is part of the strike, not the background. Combining strikes deals with it." }] },
  // plate
  w1: { ch: "plate", prompt: "You double the thickness of a plank. How much stiffer is it to bend?", options: [
    { text: "8 times", correct: true, why: "Bending stiffness goes with h³: 2³ = 8." },
    { text: "2 times", why: "Thickness helps twice over twice: more material, further from the middle, each also carrying more of the bending. Together h³." },
    { text: "4 times", why: "That would be h². For bending it is h³." }] },
  w2: { ch: "plate", prompt: "In a bending wave, how does the speed change if the frequency goes up 4 times?", options: [
    { text: "It doubles", correct: true, why: "c_B ∝ √f. √4 = 2." },
    { text: "It stays the same", why: "That's true for sound in air, not for bending waves: they are dispersive." },
    { text: "It goes up 4 times", why: "c_B grows with the square root of f." }] },
  w3: { ch: "plate", prompt: "Ice A is twice as thick as ice B (same kind of ice). Its coincidence tone is…", options: [
    { text: "half the frequency", correct: true, why: "f_c = C/h. Twice h, half f: about an octave lower." },
    { text: "twice the frequency", why: "Thicker ice is stiffer, so its bending waves are faster; they match air's speed at a lower frequency." },
    { text: "a quarter of the frequency", why: "f_c ∝ 1/h exactly in this model." }] },
  w4: { ch: "plate", prompt: "Why do you hear 'pjiu' (high first, then low) from a strike some distance away?", options: [
    { text: "High frequencies travel faster in the ice, so they arrive first", correct: true },
    { text: "The ice cools the sound down", why: "Temperature changes the speed of sound in air a little, the same for all pitches. It doesn't sort them." },
    { text: "The echo from the shore is lower", why: "The sweep comes from dispersion: each frequency has its own speed." }] },
  // thickness
  h1: { ch: "thickness", prompt: "With h = 34,300 / f (h in mm, f in Hz), what thickness does a 490 Hz tone mean?", label: "Thickness", unit: "mm", answer: 70, tol: 0.02 },
  h2: { ch: "thickness", prompt: "On the labelled recordings, 34300/f reads 0–20% too thick. Which direction is dangerous?", options: [
    { text: "Too thick: it makes ice look stronger than it is", correct: true },
    { text: "Too thin", why: "Reading too thin makes you more careful. Reading too thick makes you trust ice that isn't there." }] },
  h3: { ch: "thickness", prompt: "The best single C for h = C/f in the log-space least-squares sense is…", options: [
    { text: "the geometric mean of the points' f·h", correct: true, why: "Minimising Σ(ln h_i − ln C + ln f_i)² gives ln C = average of ln(f_i·h_i)." },
    { text: "the ordinary average of f·h", why: "That's the best fit if errors in f·h (not ratios) are what count. On log scales it's the geometric mean." },
    { text: "the largest f·h, to be safe", why: "A larger C gives larger thickness: the unsafe direction." }] },
  h4: { ch: "thickness", prompt: "Air at −20 °C instead of 0 °C: sound is about 3.7% slower. What happens to C = f·h?", options: [
    { text: "About 7% lower", correct: true, why: "C ∝ c². 0.963² ≈ 0.927." },
    { text: "About 3.7% lower", why: "C contains c squared." },
    { text: "Unchanged", why: "The air's speed sets where coincidence happens, so it enters C as c²." }] },
  // hold
  l1: { ch: "hold", prompt: "Cautious setting, clear lake ice: k = 4. What is the capacity of 12 cm?", label: "Capacity", unit: "kg", answer: 576, tol: 0.01 },
  l2: { ch: "hold", prompt: "The thickness reads 10% too high. By roughly how much is the capacity overstated?", options: [
    { text: "About 21%", correct: true, why: "P ∝ h²: 1.1² = 1.21." },
    { text: "10%", why: "Capacity grows with the square of thickness." },
    { text: "About 5%", why: "Square, not square root: 1.1² = 1.21." }] },
  l3: { ch: "hold", prompt: "Why is capacity proportional to h², not h³ like bending stiffness?", options: [
    { text: "Ice breaks when the bending stress σ = 6M/h² reaches its strength; the moment M from a load barely depends on h", correct: true },
    { text: "Because ice is half as strong as it looks", why: "Strength sets the size of A, not the power of h." },
    { text: "It's an arbitrary rule of thumb", why: "The A value is empirical, but h² comes from beam and plate theory." }] },
  // salt
  x1: { ch: "salt", prompt: "Salt makes ice a little softer and much weaker. What does that do to the app's load estimate on sea ice?", options: [
    { text: "It overstates the capacity", correct: true, why: "The softer ice is read slightly too thin, but the strength loss is much larger." },
    { text: "It understates the capacity", why: "The thickness under-read is small; the strength loss dominates." }] },
  // mixed (lab)
  m1: { ch: "lab", noWarmup: true, prompt: "Put in order: (a) find the tone in the summed spectrum, (b) detect an onset, (c) h = C/f, (d) subtract the background spectrum.", options: [
    { text: "b, d, a, c", correct: true },
    { text: "d, b, a, c", why: "The background spectrum is subtracted from a strike's spectrum, so there has to be a strike first." },
    { text: "b, a, d, c", why: "The subtraction happens before the peak is picked." }] },
  m2: { ch: "lab", noWarmup: true, prompt: "A reading says 343 Hz. Default formula. At k = 4, clear lake ice: capacity in kg?", label: "Capacity", unit: "kg", answer: 400, tol: 0.02,
    explain: "h = 34300/343 = 100 mm = 10 cm. P = 4 × 10² = 400 kg." },
  m3: { ch: "lab", noWarmup: true, prompt: "Which single assumption moves the thickness estimate most, according to the sources?", options: [
    { text: "The ice's effective Young's modulus E", correct: true, why: "Field values of about 2–4 GPa move thickness about ±10% (C ∝ 1/√E)." },
    { text: "The FFT size", why: "It sets the precision of f to a fraction of a per cent." },
    { text: "Ice density", why: "It enters under a square root and varies only a few per cent." }] },
};
