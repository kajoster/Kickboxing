# Kick Boxing Pixel

Selaimessa toimiva 8-bittinen kickboxing-peli. Pelaa: https://pierupojat.fi/Kickboxing/

- Yksinpeli bottia vastaan, tasot 1–10
- Moninpeli kahdelle: toinen tekee pelin, toinen liittyy koodilla tai QR-koodilla
- Puhelin, tabletti ja tietokone (nuolet tai WASD, lyönnit Z X C V)

Peli on pelkkiä staattisia tiedostoja, eikä sitä tarvitse kääntää. Moninpelissä [PeerJS](https://peerjs.com/) yhdistää laitteet. Jos suora yhteys ei aukea, `vara.js` kuljettaa samat viestit salattuina julkisen viestipalvelun kautta (testi: `node test/reitti.js`). QR-koodin piirtää [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator).
