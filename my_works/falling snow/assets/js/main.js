var snow = mountSnow({ tone: 'dark' });

document.getElementById('tone').addEventListener('click', function () {
  var light = document.body.classList.toggle('light');
  snow.setTone(light ? 'light' : 'dark');
  this.textContent = light ? 'Dark background' : 'Light background';
});
