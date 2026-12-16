/** Match Vietnamese lesson titles even when the search omits accents. */
export const lessonSearchKey=(value:string)=>
 value.normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("vi").replace(/đ/g,"d").trim().replace(/\s+/g," ");
