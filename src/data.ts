import { MenuItem, FoodStall, VoteOption } from './types';

export const FOOD_STALLS: FoodStall[] = [
  {
    id: 'stall_1',
    name: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
    description: 'อาหารตามสั่งรสเด็ด ปรุงร้อนทุกจาน เสิร์ฟเร็ว ทันใจนักศึกษา',
    image: 'https://images.unsplash.com/photo-1563245372-f21724e3856d?auto=format&fit=crop&q=80&w=500',
    rating: 4.8,
    popularMenu: 'กะเพราหมูกรอบไข่ดาว',
    isPopular: true
  },
  {
    id: 'stall_2',
    name: 'ร้านข้าวมันไก่ VU',
    description: 'ข้าวมันไก่สูตรไหหลำแท้ ไก่ต้มเนื้อนุ่ม ไก่กรอบแป้งบาง น้ำจิ้มรสเด็ดสูตรพิเศษ',
    image: 'https://images.unsplash.com/photo-1626132647523-66f5bf380027?auto=format&fit=crop&q=80&w=500',
    rating: 4.7,
    popularMenu: 'ข้าวมันไก่ผสม (ต้ม+ทอด)',
    isPopular: true
  },
  {
    id: 'stall_3',
    name: 'ก๋วยเตี๋ยวเรือมิตรภาพ',
    description: 'ก๋วยเตี๋ยวเรือน้ำตกสูตรเข้มข้น ลูกชิ้นปิ้ง น้ำซุปกลมกล่อม หอมเครื่องเทศ',
    image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&q=80&w=500',
    rating: 4.6,
    popularMenu: 'เส้นเล็กน้ำตกเนื้อพิเศษ'
  },
  {
    id: 'stall_4',
    name: 'เย็นใจ ชงดี & เบเกอรี่',
    description: 'เครื่องดื่มชา กาแฟ น้ำผลไม้โซดา และขนมปังอบสดใหม่ทุกเช้า ราคาเป็นกันเอง',
    image: 'https://images.unsplash.com/photo-1541167760496-1628856ab772?auto=format&fit=crop&q=80&w=500',
    rating: 4.9,
    popularMenu: 'ชาไทยพ่นไฟเฉาก๊วย',
    isPopular: true
  },
  {
    id: 'stall_5',
    name: 'ร้านข้าวแกงปักษ์ใต้ เมืองคอน',
    description: 'ข้าวแกงใต้แท้ รสชาติเผ็ดร้อนจัดจ้าน ผักเหนาะฟรี น้ำพริกฟรี!',
    image: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&q=80&w=500',
    rating: 4.5,
    popularMenu: 'ข้าวราดคั่วกลิ้งหมู+ไข่พะโล้'
  }
];

export const MENU_ITEMS: MenuItem[] = [
  // Kitchen Somsri (ตามสั่ง)
  {
    id: 'menu_1_1',
    name: 'ข้าวราดกะเพราหมูสับ',
    price: 45,
    description: 'กะเพราหมูสับผัดแห้งๆ เผ็ดร้อนด้วยพริกขี้หนูสวนและใบกะเพราหอมๆ เสิร์ฟราดข้าวสวยร้อนๆ',
    image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&q=80&w=500',
    category: 'อาหารตามสั่ง',
    stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
    prepTime: 5,
    rating: 4.9,
    available: true,
    customization: [
      {
        title: 'เลือกประเภทเนื้อสัตว์',
        required: true,
        options: [
          { name: 'หมูสับ', price: 0 },
          { name: 'ไก่สับ', price: 0 },
          { name: 'หมูกรอบ', price: 15 },
          { name: 'ทะเล (กุ้ง+หมึก)', price: 15 }
        ]
      },
      {
        title: 'ระดับความเผ็ด',
        required: true,
        options: [
          { name: 'ไม่เผ็ดเลย', price: 0 },
          { name: 'เผ็ดน้อย', price: 0 },
          { name: 'เผ็ดปานกลาง (ปกติ)', price: 0 },
          { name: 'เผ็ดจัดจ้าน (พริก 10 เม็ด)', price: 0 }
        ]
      },
      {
        title: 'ไข่ดาว/ไข่เจียว',
        required: false,
        options: [
          { name: 'เพิ่มไข่ดาวกรอบ', price: 7 },
          { name: 'เพิ่มไข่เจียวหอมๆ', price: 10 }
        ]
      }
    ]
  },
  {
    id: 'menu_1_2',
    name: 'ข้าวผัดต้มยำทะเลแห้ง',
    price: 55,
    description: 'ข้าวผัดสมุนไพรเครื่องต้มยำเข้มข้น คลุกเคล้ากุ้งและหมึกสดๆ บีบมะนาวซีกเพิ่มความเปรี้ยวสะใจ',
    image: 'https://images.unsplash.com/photo-1551183053-bf91a1d81141?auto=format&fit=crop&q=80&w=500',
    category: 'อาหารตามสั่ง',
    stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
    prepTime: 7,
    rating: 4.7,
    available: true,
    customization: [
      {
        title: 'ไข่ดาว/ไข่เจียว',
        required: false,
        options: [
          { name: 'เพิ่มไข่ดาวกรอบ', price: 7 },
          { name: 'เพิ่มไข่เจียวหอมๆ', price: 10 }
        ]
      }
    ]
  },
  {
    id: 'menu_1_3',
    name: 'ข้าวหมูกระเทียมพริกไทย',
    price: 45,
    description: 'หมูชิ้นนุ่มหมักซอส ผัดกระเทียมโทนและพริกไทยดำ ราดข้าวสวยร้อนๆ หอมกลิ่นกระเทียมเจียว',
    image: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&q=80&w=500',
    category: 'อาหารตามสั่ง',
    stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
    prepTime: 4,
    rating: 4.8,
    available: true,
    customization: [
      {
        title: 'ไข่ดาว/ไข่เจียว',
        required: false,
        options: [
          { name: 'เพิ่มไข่ดาวกรอบ', price: 7 },
          { name: 'เพิ่มไข่เจียวหอมๆ', price: 10 }
        ]
      }
    ]
  },
  {
    id: 'menu_1_4',
    name: 'ราดหน้าหมูนุ่มเส้นใหญ่ยอดผัก',
    price: 45,
    description: 'ราดหน้าเส้นใหญ่เหนียวนุ่ม ผัดเต้าเจี้ยวหอมกรุ่น น้ำราดข้นกำลังดี ผักคะน้าฮ่องกงกรอบอร่อย',
    image: 'https://images.unsplash.com/photo-1618040996337-56904b7850b9?auto=format&fit=crop&q=80&w=500',
    category: 'อาหารตามสั่ง',
    stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
    prepTime: 6,
    rating: 4.6,
    available: true,
    customization: [
      {
        title: 'ขนาดเสิร์ฟ',
        required: true,
        options: [
          { name: 'ธรรมดา', price: 0 },
          { name: 'พิเศษเพิ่มเส้นเพิ่มหมู', price: 10 }
        ]
      }
    ]
  },

  // VU Chicken Rice (ข้าวมันไก่)
  {
    id: 'menu_2_1',
    name: 'ข้าวมันไก่ต้มสูตรพิเศษ',
    price: 40,
    description: 'ข้าวมันเมล็ดสวยไม่มันเยิ้ม หอมขิงและกระเทียม ไก่ต้มเนื้ออก/น่อง นุ่มฉ่ำ เสิร์ฟพร้อมน้ำซุปฟักร้อนๆ',
    image: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&q=80&w=500',
    category: 'อาหารจานเดียว',
    stallName: 'ร้านข้าวมันไก่ VU',
    prepTime: 3,
    rating: 4.8,
    available: true,
    customization: [
      {
        title: 'เลือกส่วนของไก่',
        required: true,
        options: [
          { name: 'เนื้ออกล้วน (ไม่หนัง)', price: 0 },
          { name: 'เนื้อน่องติดหนัง (นุ่มมาก)', price: 0 },
          { name: 'เนื้อสะโพก', price: 0 }
        ]
      },
      {
        title: 'ขนาดเสิร์ฟ',
        required: true,
        options: [
          { name: 'ธรรมดา', price: 0 },
          { name: 'พิเศษไก่ / พิเศษข้าว', price: 10 }
        ]
      },
      {
        title: 'เพิ่มเครื่องเคียง',
        required: false,
        options: [
          { name: 'เพิ่มเครื่องในไก่', price: 5 },
          { name: 'เพิ่มไข่ต้มมะตูม 1 ซีก', price: 7 }
        ]
      }
    ]
  },
  {
    id: 'menu_2_2',
    name: 'ข้าวมันไก่ทอดกรอบ',
    price: 45,
    description: 'ข้าวมันทานคู่อกไก่ชุบเกล็ดขนมปังทอดกรอบสีทอง หั่นชิ้นพอดีคำ เสิร์ฟพร้อมน้ำจิ้มไก่หวานอมเปรี้ยว',
    image: 'https://images.unsplash.com/photo-1562967914-608f82629710?auto=format&fit=crop&q=80&w=500',
    category: 'อาหารจานเดียว',
    stallName: 'ร้านข้าวมันไก่ VU',
    prepTime: 3,
    rating: 4.7,
    available: true,
    customization: [
      {
        title: 'ขนาดเสิร์ฟ',
        required: true,
        options: [
          { name: 'ธรรมดา', price: 0 },
          { name: 'พิเศษ', price: 10 }
        ]
      }
    ]
  },
  {
    id: 'menu_2_3',
    name: 'ข้าวมันไก่ผสม (ต้ม + ทอด)',
    price: 50,
    description: 'ทูอินวันสำหรับคนรักพี่เสียดายน้อง ได้ทานทั้งไก่ต้มเนื้อนุ่มฉ่ำและไก่ทอดกรุบกรอบในจานเดียว',
    image: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&q=80&w=500',
    category: 'อาหารจานเดียว',
    stallName: 'ร้านข้าวมันไก่ VU',
    prepTime: 3,
    rating: 4.9,
    available: true,
    customization: [
      {
        title: 'ขนาดเสิร์ฟ',
        required: true,
        options: [
          { name: 'ธรรมดา', price: 0 },
          { name: 'พิเศษบิ๊กเบิ้ม', price: 15 }
        ]
      }
    ]
  },
  {
    id: 'menu_2_4',
    name: 'ข้าวมันไก่ย่างอบน้ำผึ้ง',
    price: 45,
    description: 'ข้าวมันร้อนๆ ทานคู่กับสะโพกไก่หมักน้ำผึ้งอบจนหนังสีสวย หอมกลิ่นอายย่างกระทะร้อน เสิร์ฟพร้อมน้ำจิ้มแจ่วรสเด็ด',
    image: 'https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?auto=format&fit=crop&q=80&w=500',
    category: 'อาหารจานเดียว',
    stallName: 'ร้านข้าวมันไก่ VU',
    prepTime: 3,
    rating: 4.8,
    available: true,
    customization: [
      {
        title: 'ขนาดเสิร์ฟ',
        required: true,
        options: [
          { name: 'ธรรมดา', price: 0 },
          { name: 'พิเศษอบน้ำผึ้งฉ่ำๆ', price: 15 }
        ]
      }
    ]
  },
  {
    id: 'menu_2_5',
    name: 'ไก่สับจานเดี่ยวสูตรพิเศษ (แบ่งปัน)',
    price: 120,
    description: 'ไก่ต้มหรือไก่ทอด (เลือกผสมได้) สับจานใหญ่ฉ่ำๆ เหมาะสำหรับการแบ่งปัน 2-3 คน เสิร์ฟคู่กับน้ำจิ้มสูตรลับและน้ำซุปจุใจ (ไม่รวมข้าวมัน)',
    image: 'https://images.unsplash.com/photo-1626132647523-66f5bf380027?auto=format&fit=crop&q=80&w=500',
    category: 'อาหารจานเดียว',
    stallName: 'ร้านข้าวมันไก่ VU',
    prepTime: 4,
    rating: 4.9,
    available: true,
    customization: [
      {
        title: 'เลือกประเภทไก่สับ',
        required: true,
        options: [
          { name: 'ไก่ต้มล้วน', price: 0 },
          { name: 'ไก่ทอดล้วน', price: 0 },
          { name: 'ไก่ต้มผสมไก่ทอด', price: 10 }
        ]
      }
    ]
  },

  // Noodles (ก๋วยเตี๋ยว)
  {
    id: 'menu_3_1',
    name: 'ก๋วยเตี๋ยวเรือหมูน้ำตกเข้มข้น',
    price: 40,
    description: 'เส้นเหนียวนุ่มในน้ำซุปน้ำตกปรุงเสร็จสมุนไพรจีนเข้มข้น รสเปรี้ยวเค็มเผ็ดพอดี ใส่หมูนุ่ม ตับสด และลูกชิ้นชั้นดี',
    image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&q=80&w=500',
    category: 'ก๋วยเตี๋ยว',
    stallName: 'ก๋วยเตี๋ยวเรือมิตรภาพ',
    prepTime: 4,
    rating: 4.7,
    available: true,
    customization: [
      {
        title: 'เลือกประเภทเส้น',
        required: true,
        options: [
          { name: 'เส้นเล็ก', price: 0 },
          { name: 'เส้นใหญ่', price: 0 },
          { name: 'เส้นหมี่ขาว', price: 0 },
          { name: 'บะหมี่เหลือง', price: 0 },
          { name: 'วุ้นเส้น', price: 5 }
        ]
      },
      {
        title: 'ความเข้มข้นของน้ำซุป',
        required: true,
        options: [
          { name: 'น้ำตกเข้มข้น (ปกติ)', price: 0 },
          { name: 'น้ำตกคลุกคลิก (ข้นมาก)', price: 0 },
          { name: 'น้ำใส / น้ำแห้ง', price: 0 }
        ]
      },
      {
        title: 'ท็อปปิ้งเพิ่มเติม',
        required: false,
        options: [
          { name: 'เพิ่มแคบหมูกรอบพรีเมียม', price: 10 },
          { name: 'เพิ่มลูกชิ้นปิ้ง 2 ลูก', price: 10 }
        ]
      }
    ]
  },
  {
    id: 'menu_3_2',
    name: 'ก๋วยเตี๋ยวต้มยำไข่มะตูม',
    price: 45,
    description: 'ต้มยำสูตรพริกเผารสแซ่บ บีบมะนาวแท้ โรยถั่วลิสงคั่วบดใหม่ โรยเกี๊ยวกรอบคู่ไข่มะตูมสีสวยยางมะตูมเยิ้มๆ',
    image: 'https://images.unsplash.com/photo-1552611052-33e04de081de?auto=format&fit=crop&q=80&w=500',
    category: 'ก๋วยเตี๋ยว',
    stallName: 'ก๋วยเตี๋ยวเรือมิตรภาพ',
    prepTime: 4,
    rating: 4.6,
    available: true,
    customization: [
      {
        title: 'เลือกประเภทเส้น',
        required: true,
        options: [
          { name: 'เส้นเล็ก', price: 0 },
          { name: 'บะหมี่เหลือง', price: 0 },
          { name: 'เกี๊ยมอี๋', price: 5 }
        ]
      }
    ]
  },
  {
    id: 'menu_3_3',
    name: 'ก๋วยเตี๋ยวเรือเนื้อวากิวสะดุ้งไฟ',
    price: 70,
    description: 'เนื้อสะโพกบางสไตล์วากิวสะดุ้งน้ำซุปร้อนๆ กึ่งดิบกึ่งสุกสุดนุ่มนวล น้ำซุปน้ำตกเข้มข้นปรุงแซ่บ โรยผักหอมและแคบหมูเกลียวกรอบ',
    image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&q=80&w=500',
    category: 'ก๋วยเตี๋ยว',
    stallName: 'ก๋วยเตี๋ยวเรือมิตรภาพ',
    prepTime: 3,
    rating: 4.9,
    available: true,
    customization: [
      {
        title: 'เลือกประเภทเส้น',
        required: true,
        options: [
          { name: 'เส้นเล็ก', price: 0 },
          { name: 'เส้นใหญ่', price: 0 },
          { name: 'เส้นหมี่ขาว', price: 0 },
          { name: 'บะหมี่เหลือง', price: 0 }
        ]
      },
      {
        title: 'ความสุกของเนื้อวากิว',
        required: true,
        options: [
          { name: 'สะดุ้งไฟ Medium Rare (แนะนำ)', price: 0 },
          { name: 'สุกกำลังดี Medium Well', price: 0 },
          { name: 'สุกเต็มที่ Well Done', price: 0 }
        ]
      }
    ]
  },
  {
    id: 'menu_3_4',
    name: 'ลูกชิ้นหมูปิ้งมิตรภาพ (ชุด 4 ไม้)',
    price: 40,
    description: 'ลูกชิ้นหมูล้วนเกรดเอ ปิ้งร้อนๆ จนผิวกรอบนอกนุ่มใน ราดด้วยน้ำจิ้มมะขามเปียกสูตรโบราณ เผ็ดหวานลงตัว เคียงด้วยแตงกวาสด',
    image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&q=80&w=500',
    category: 'ก๋วยเตี๋ยว',
    stallName: 'ก๋วยเตี๋ยวเรือมิตรภาพ',
    prepTime: 3,
    rating: 4.8,
    available: true,
    customization: [
      {
        title: 'เพิ่มน้ำจิ้ม',
        required: true,
        options: [
          { name: 'น้ำจิ้มมะขามเปียกปกติ', price: 0 },
          { name: 'น้ำจิ้มมะขามเปียกเผ็ดคูณสอง', price: 0 },
          { name: 'แยกน้ำจิ้ม', price: 0 }
        ]
      }
    ]
  },

  // Drinks (เครื่องดื่ม)
  {
    id: 'menu_4_1',
    name: 'ชาไทยพ่นไฟเฉาก๊วย',
    price: 35,
    description: 'ชาไทยโบราณคั้นสด หอมมัน ชาเข้มสะใจ ด้านบนเบิร์นน้ำตาลทรายแดงหอมๆ ทานคู่กับเฉาก๊วยหนึบๆ',
    image: 'https://images.unsplash.com/photo-1541167760496-1628856ab772?auto=format&fit=crop&q=80&w=500',
    category: 'เครื่องดื่ม/ของหวาน',
    stallName: 'เย็นใจ ชงดี & เบเกอรี่',
    prepTime: 2,
    rating: 4.9,
    available: true,
    customization: [
      {
        title: 'ระดับความหวาน',
        required: true,
        options: [
          { name: 'หวานปกติ (100%)', price: 0 },
          { name: 'หวานน้อยมาก (25%)', price: 0 },
          { name: 'หวานกำลังดี (50%)', price: 0 },
          { name: 'ไม่หวานเลย (0%)', price: 0 }
        ]
      },
      {
        title: 'เพิ่มท็อปปิ้ง',
        required: false,
        options: [
          { name: 'เพิ่มวิปครีมเนื้อนุ่ม', price: 10 },
          { name: 'เพิ่มไข่มุกหนึบหนับ', price: 5 }
        ]
      }
    ]
  },
  {
    id: 'menu_4_2',
    name: 'โกโก้เข้มข้นดับเบิ้ลช็อก',
    price: 30,
    description: 'โกโก้นำเข้าจากดัตช์ ชงสไตล์ดาร์ก เข้มข้นหวานมันกำลังดี ถูกใจคอช็อกโกแลตเข้มข้นชัวร์',
    image: 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&q=80&w=500',
    category: 'เครื่องดื่ม/ของหวาน',
    stallName: 'เย็นใจ ชงดี & เบเกอรี่',
    prepTime: 2,
    rating: 4.8,
    available: true,
    customization: [
      {
        title: 'ระดับความเข้มข้น',
        required: true,
        options: [
          { name: 'เข้มข้นปกติ', price: 0 },
          { name: 'ดาร์กดับเบิ้ล (ขมนำ)', price: 5 }
        ]
      }
    ]
  },
  {
    id: 'menu_4_3',
    name: 'แดงมะนาวโซดาซ่าสะใจ',
    price: 25,
    description: 'น้ำแดงเฮลซ์บลูบอยผสมมะนาวคั้นสดและโซดาซ่าเย็นเจี๊ยบ ดับกระหายคลายร้อนในคาบเรียนบ่ายได้เยี่ยม',
    image: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&q=80&w=500',
    category: 'เครื่องดื่ม/ของหวาน',
    stallName: 'เย็นใจ ชงดี & เบเกอรี่',
    prepTime: 2,
    rating: 4.5,
    available: true,
    customization: [
      {
        title: 'ระดับความหวาน',
        required: true,
        options: [
          { name: 'หวานซ่าลงตัว', price: 0 },
          { name: 'หวานน้อยพรีเมียม', price: 0 }
        ]
      }
    ]
  },
  {
    id: 'menu_4_4',
    name: 'ขนมปังเนยนมภูเขาไฟไมโลปิ้ง',
    price: 30,
    description: 'ขนมปังแผ่นหนาปิ้งเนยสดเยิ้มๆ ราดนมข้นหวานเข้มข้น และโรยผงไมโลแท้พูนช้อนสไตล์ภูเขาไฟ ทานร้อนๆ ฟินมาก',
    image: 'https://images.unsplash.com/photo-1587314168485-3236d6710814?auto=format&fit=crop&q=80&w=500',
    category: 'เครื่องดื่ม/ของหวาน',
    stallName: 'เย็นใจ ชงดี & เบเกอรี่',
    prepTime: 4,
    rating: 4.9,
    available: true,
    customization: [
      {
        title: 'เลือกขนมปัง',
        required: true,
        options: [
          { name: 'ขนมปังขาวหนานุ่ม', price: 0 },
          { name: 'ขนมปังโฮลวีตเพื่อสุขภาพ', price: 5 }
        ]
      }
    ]
  },
  {
    id: 'menu_4_5',
    name: 'ครัวซองต์เนยสดฝรั่งเศสซอสมะพร้าวอ่อน',
    price: 55,
    description: 'ครัวซองต์อบร้อนแป้งกรอบเป็นชั้นๆ ราดซอสมะพร้าวอ่อนเนียนละมุน หอมหวานสดชื่น ท็อปด้วยเนื้อมะพร้าวอ่อนเน้นๆ',
    image: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&q=80&w=500',
    category: 'เครื่องดื่ม/ของหวาน',
    stallName: 'เย็นใจ ชงดี & เบเกอรี่',
    prepTime: 3,
    rating: 4.8,
    available: true,
    customization: [
      {
        title: 'อุ่นร้อน',
        required: true,
        options: [
          { name: 'อบร้อนกรอบๆ (แนะนำ)', price: 0 },
          { name: 'รับแบบไม่อุ่นร้อน', price: 0 }
        ]
      }
    ]
  },
  {
    id: 'menu_4_6',
    name: 'กาแฟสดชงดีสูตรซิกเนเจอร์ (เอสเพรสโซ่เย็น)',
    price: 35,
    description: 'กาแฟเอสเพรสโซ่เข้มข้นสไตล์ไทย ผสมผสานนมสดและครีมสูตรชงดี หอมกรุ่นตื่นเต็มตา คาเฟอีนพร้อมลุยทุกคาบเรียน',
    image: 'https://images.unsplash.com/photo-1507133750040-4a8f57021571?auto=format&fit=crop&q=80&w=500',
    category: 'เครื่องดื่ม/ของหวาน',
    stallName: 'เย็นใจ ชงดี & เบเกอรี่',
    prepTime: 2,
    rating: 4.7,
    available: true,
    customization: [
      {
        title: 'ระดับความหวาน',
        required: true,
        options: [
          { name: 'หวานปกติ (100%)', price: 0 },
          { name: 'หวานน้อย (50%)', price: 0 },
          { name: 'หวานน้อยมาก (25%)', price: 0 },
          { name: 'ไม่หวานเลย (0%)', price: 0 }
        ]
      }
    ]
  },

  // Southern Curry (ข้าวแกง)
  {
    id: 'menu_5_1',
    name: 'ข้าวแกงราด 2 อย่าง',
    price: 40,
    description: 'ข้าวราดแกงปักษ์ใต้แท้ๆ เลือกกับข้าวแสนอร่อยได้ 2 อย่าง ฟรีน้ำพริกกะปิและผักเหนาะสดสะอาด',
    image: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&q=80&w=500',
    category: 'อาหารจานเดียว',
    stallName: 'ร้านข้าวแกงปักษ์ใต้ เมืองคอน',
    prepTime: 2,
    rating: 4.7,
    available: true,
    customization: [
      {
        title: 'เลือกกับข้าวอย่างที่ 1',
        required: true,
        options: [
          { name: 'คั่วกลิ้งหมูเผ็ดร้อน', price: 0 },
          { name: 'แกงส้มยอดมะพร้าวอ่อนกุ้ง', price: 0 },
          { name: 'แกงไตปลาพัทลุง', price: 0 },
          { name: 'ไข่พะโล้สมุนไพร (ไม่เผ็ด)', price: 0 },
          { name: 'ไก่ทอดหาดใหญ่', price: 5 }
        ]
      },
      {
        title: 'เลือกกับข้าวอย่างที่ 2',
        required: true,
        options: [
          { name: 'ไข่พะโล้สมุนไพร', price: 0 },
          { name: 'คั่วกลิ้งหมูเผ็ดร้อน', price: 0 },
          { name: 'ผัดผักกูดน้ำมันหอย', price: 0 },
          { name: 'แกงไตปลาสุดแซ่บ', price: 0 },
          { name: 'ไข่ดาวลูกเขยหวานนำ', price: 0 }
        ]
      }
    ]
  }
];

export const INITIAL_VOTING_OPTIONS: VoteOption[] = [
  // Stall 1: ครัวเจ๊สมศรี อาหารตามสั่ง
  {
    id: 'vote_1_1',
    name: 'กะเพราเนื้อโคขุนสับพริกแห้งไข่ดาวลาวา',
    stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
    price: 65,
    image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&q=80&w=500',
    votes: 42,
    preOrdersCount: 8,
    votedUsers: []
  },
  {
    id: 'vote_1_2',
    name: 'ข้าวผัดรถไฟหมูหมักสูตรโบราณ',
    stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
    price: 50,
    image: 'https://images.unsplash.com/photo-1551183053-bf91a1d81141?auto=format&fit=crop&q=80&w=500',
    votes: 28,
    preOrdersCount: 3,
    votedUsers: []
  },
  // Stall 2: ร้านข้าวมันไก่ VU
  {
    id: 'vote_2_1',
    name: 'ข้าวมันส้มตำไก่กรอบพรีเมียม',
    stallName: 'ร้านข้าวมันไก่ VU',
    price: 55,
    image: 'https://images.unsplash.com/photo-1562967914-608f82629710?auto=format&fit=crop&q=80&w=500',
    votes: 35,
    preOrdersCount: 6,
    votedUsers: []
  },
  {
    id: 'vote_2_2',
    name: 'ข้าวมันไก่ย่างถ่านอบซอสน้ำผึ้งป่า',
    stallName: 'ร้านข้าวมันไก่ VU',
    price: 55,
    image: 'https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?auto=format&fit=crop&q=80&w=500',
    votes: 51,
    preOrdersCount: 14,
    votedUsers: []
  },
  // Stall 3: ก๋วยเตี๋ยวเรือมิตรภาพ
  {
    id: 'vote_3_1',
    name: 'บะหมี่แห้งยำเนื้อสไลด์สะดุ้งไฟ',
    stallName: 'ก๋วยเตี๋ยวเรือมิตรภาพ',
    price: 65,
    image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&q=80&w=500',
    votes: 39,
    preOrdersCount: 5,
    votedUsers: []
  },
  // Stall 4: เย็นใจ ชงดี & เบเกอรี่
  {
    id: 'vote_4_1',
    name: 'ชาเขียวมัทฉะแท้มะพร้าวน้ำหอมสด',
    stallName: 'เย็นใจ ชงดี & เบเกอรี่',
    price: 45,
    image: 'https://images.unsplash.com/photo-1541167760496-1628856ab772?auto=format&fit=crop&q=80&w=500',
    votes: 47,
    preOrdersCount: 11,
    votedUsers: []
  },
  // Stall 5: ร้านข้าวแกงปักษ์ใต้ เมืองคอน
  {
    id: 'vote_5_1',
    name: 'แกงส้มปลากะพงยอดมะพร้าวอ่อนคู่ไข่เจียวชะอม',
    stallName: 'ร้านข้าวแกงปักษ์ใต้ เมืองคอน',
    price: 55,
    image: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&q=80&w=500',
    votes: 31,
    preOrdersCount: 4,
    votedUsers: []
  }
];

export const INITIAL_PROMOTIONS = [
  {
    id: 'promo_1',
    title: 'ข้าวมันไก่ผสมลดพิเศษฉลองเทอมใหม่! 🍗',
    description: 'ข้าวมันไก่ผสมสูตรพิเศษ (ต้ม+ทอด) จานใหญ่จุใจ ลดเหลือเพียง 40 บาท จากปกติ 50 บาท วันนี้วันเดียวเท่านั้น!',
    stallName: 'ร้านข้าวมันไก่ VU',
    type: 'discount',
    value: 10,
    originalPrice: 50,
    promoPrice: 40,
    menuItemId: 'menu_2_3', // Links to ข้าวมันไก่ผสม
    imageUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&q=80&w=500',
    tag: 'ลด ฿10',
    claimedBy: [],
    expiryTime: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString() // 4 hours from now
  },
  {
    id: 'promo_2',
    title: 'คูปองลด ชาไทยพ่นไฟเฉาก๊วย ดับร้อนยามบ่าย! 🧋',
    description: 'รับส่วนลดทันที 15 บาท เมื่อสั่งเมนู ชาไทยพ่นไฟเฉาก๊วย กดรับคูปองแล้วนำไปใช้เป็นส่วนลดที่ตะกร้าสั่งซื้อได้เลย!',
    stallName: 'เย็นใจ ชงดี & เบเกอรี่',
    type: 'coupon',
    value: 15,
    menuItemId: 'menu_4_1', // Links to ชาไทยพ่นไฟเฉาก๊วย
    imageUrl: 'https://images.unsplash.com/photo-1541167760496-1628856ab772?auto=format&fit=crop&q=80&w=500',
    code: 'YENJAI15',
    tag: 'คูปอง ฿15',
    claimedBy: [],
    expiryTime: new Date(Date.now() + 10 * 60 * 60 * 1000).toISOString() // 10 hours from now
  },
  {
    id: 'promo_3',
    title: 'เนื้อวากิวพรีเมียมราคาพิเศษ! ด่วนสุด 30 นาทีทอง 🥩🔥',
    description: 'จัดหนักลดราคากระชากใจ "ก๋วยเตี๋ยวเรือเนื้อวากิวสะดุ้งไฟ" จากปกติ 70 บาท เหลือเพียง 55 บาทเท่านั้น ห้ามพลาด!',
    stallName: 'ก๋วยเตี๋ยวเรือมิตรภาพ',
    type: 'limited_offer',
    value: 15,
    originalPrice: 70,
    promoPrice: 55,
    menuItemId: 'menu_3_3', // Links to ก๋วยเตี๋ยวเรือเนื้อวากิวสะดุ้งไฟ
    imageUrl: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&q=80&w=500',
    tag: '⚡ นาทีทอง ⚡',
    claimedBy: [],
    expiryTime: new Date(Date.now() + 30 * 60 * 1000).toISOString() // 30 mins from now
  }
];

