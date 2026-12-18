export default function PhotoInputFields({ picker }) {
  return (
    <>
      <input
        accept="image/*"
        capture="environment"
        className="farmer-file-input"
        onChange={picker.handleFileChange}
        ref={picker.cameraInput}
        type="file"
      />
      <input
        accept="image/*"
        className="farmer-file-input"
        onChange={picker.handleFileChange}
        ref={picker.galleryInput}
        type="file"
      />
    </>
  )
}
