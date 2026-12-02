# Tài sản và giấy phép

- `public/art/*.svg` lấy từ [Twemoji 14.0.2](https://github.com/twitter/twemoji/tree/v14.0.2/assets/svg), © Twitter, Inc. và các cộng tác viên, theo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- `public/art/wrestlers.png` ghép đầu nhân vật Twemoji với trang phục và tư thế do dự án tạo. Spritesheet có 10 nhân vật × 6 khung và áp dụng CC BY 4.0. Có thể tái tạo bằng `node scripts/make-art.mjs`.
- `public/art/hero-*.webp` dùng cùng hình nhân vật theo CC BY 4.0. Ảnh trong `public/covers/` chụp từ game Party Arena trong Chrome, có chứa các hình nhân vật và đạo cụ Twemoji đã ghi công ở trên.
- Sân và HUD được tạo trong dự án bằng Phaser. Một số hiệu ứng âm thanh dự phòng dùng Web Audio.
- Đền Vàng của Color Rush được vẽ bằng hình học và phép chiếu trong dự án. Các ảnh tham chiếu không được đưa vào bản game.
- Hình Đảo Cát, thuyền, mặt nước và spritesheet võ sĩ tại `public/art/sumo/` do dự án tạo bằng `scripts/make-sumo-art.ts`. Ảnh tham chiếu không được đóng gói vào game.

- Sáu nền đấu trường và cụm nấm trong `public/zombie/` được tạo riêng cho Zombie Invasion. Ảnh tham chiếu không được đóng gói vào game.

Bản giấy phép đi kèm tại `public/art/LICENSE-GRAPHICS.txt`.

## Nhạc và hiệu ứng âm thanh

Nhạc trong `public/audio/music/` của Kevin MacLeod ([Incompetech](https://incompetech.com/music/royalty-free/music.html)), theo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Bản MP3 được giữ nguyên và đổi tên tệp theo game.

- `symbol-survival.mp3` · [Space Fighter Loop](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100672)
- `forklift-frenzy.mp3` · [The Builder](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1400016)
- `crown-capture.mp3` · [The Britons](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN2600004)
- `gift-thief.mp3` · [Monkeys Spinning Monkeys](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1400011)
- `sumo.mp3` · [Five Armies](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100875)
- `color.mp3` · [Pixelland](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1500076)
- `bomb-tag.mp3` · [Run Amok](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1400024)
- `animal-kart.mp3` · [Rocket Power](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1600038)
- `animal-football.mp3` · [Undaunted](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1400025)
- `zombie.mp3` · [Epic Unease](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100406)
- `animal-kitchen.mp3` · [Carefree](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1400037)

Hiệu ứng trong `public/audio/sfx/` của Kenney, theo [CC0](https://creativecommons.org/publicdomain/zero/1.0/), lấy từ [Interface Sounds](https://opengameart.org/content/interface-sounds), [RPG Sound Effects](https://opengameart.org/node/21999) và [Short Music Jingles](https://opengameart.org/content/85-short-music-jingles). Tệp được đổi tên theo sự kiện sử dụng.
